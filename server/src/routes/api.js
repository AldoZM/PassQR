import express from 'express';
import XLSX from 'xlsx';
import crypto from 'crypto';
import os from 'os';
import db from '../db.js';
import { validateSessionToken, generateSessionToken } from '../tokenManager.js';
import { pinEsValido } from '../pinProfesor.js';
import { construirReporte } from '../reportes.js';
import { registroCsv } from '../registroCsv.js';
import { credencial } from '../credencial.js';

function getAllValidIps() {
  const interfaces = os.networkInterfaces();
  const validIps = [];

  for (const [name, ifaces] of Object.entries(interfaces)) {
    const lowerName = name.toLowerCase();
    // Skip virtual/vpn adapters
    if (lowerName.includes('tailscale') || lowerName.includes('virtual') || lowerName.includes('loopback') || lowerName.includes('bluetooth') || lowerName.includes('wsl')) {
      continue;
    }

    for (const iface of ifaces) {
      if (iface.family === 'IPv4' && !iface.internal) {
        // Skip autoconfig 169.254.x.x
        if (iface.address.startsWith('169.254.')) continue;
        // Skip Tailscale CGNAT 100.x.x.x
        if (iface.address.startsWith('100.')) continue;

        validIps.push({
          name,
          ip: iface.address,
          isLan: iface.address.startsWith('192.168.') || iface.address.startsWith('10.') || iface.address.startsWith('172.')
        });
      }
    }
  }

  // Prioritize 192.168.x.x or 10.x.x.x LAN IPs
  validIps.sort((a, b) => (b.isLan ? 1 : 0) - (a.isLan ? 1 : 0));
  return validIps;
}

function getLocalIp() {
  const ips = getAllValidIps();
  if (ips.length > 0) return ips[0].ip;
  return '192.168.100.4';
}

/**
 * Quita la llave HMAC antes de responder. Es lo unico que impide falsificar
 * el QR: si sale de la API, cualquiera puede generar tokens validos.
 */
/** Hora local en HH:MM:SS, que es como la lee el profesor. */
function horaLocal(fecha = new Date()) {
  return [fecha.getHours(), fecha.getMinutes(), fecha.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

function sinLlave(sesion) {
  if (!sesion) return sesion;
  const { secret_key, ...publica } = sesion;
  return publica;
}

/**
 * Rutas que solo el profesor puede tocar.
 *
 * El PIN se acepta por encabezado x-teacher-pin o por query ?pin=, porque la
 * descarga del Excel se abre con window.open y no puede mandar encabezados.
 */
function exigirProfesor(req, res, next) {
  // TEACHER_PIN en el entorno manda sobre todo: es la valvula de escape para
  // despliegues donde no hay disco donde guardar el archivo de credencial.
  const pinDelEntorno = process.env.TEACHER_PIN;

  if (!pinDelEntorno && !credencial.estaConfigurada()) {
    return res.status(503).json({
      error: 'Todavia no hay credencial de profesor. Abre el panel en la laptop para crearla.',
      credencialPendiente: true
    });
  }

  const recibido = req.get('x-teacher-pin') || req.query.pin;
  const valido = pinDelEntorno ? pinEsValido(recibido) : credencial.verificar(recibido);

  if (!recibido || !valido) {
    return res.status(401).json({ error: 'Credencial de profesor invalida o ausente.' });
  }

  next();
}

/**
 * El alta de la credencial solo se acepta desde la propia laptop del profesor.
 *
 * Sin esto, en el salon gana quien llegue primero: un alumno con la URL podria
 * configurar la credencial y dejar al profesor fuera de su propia clase. El
 * arranque de un boton abre justamente http://localhost, asi que el flujo
 * normal no se entera de esta restriccion.
 */
export function esPeticionLocal(ip) {
  if (!ip) return false;
  const limpia = String(ip).replace(/^::ffff:/, '');
  return limpia === '127.0.0.1' || limpia === '::1' || limpia === 'localhost';
}

export function createApiRouter(io) {
  const router = express.Router();

  // ==========================================
  // CREDENCIAL DEL PROFESOR
  // ==========================================

  // Publica a proposito: el panel necesita saber si toca dar de alta.
  // No revela nada util, solo si existe credencial y de que tipo es.
  router.get('/auth/estado', (req, res) => {
    if (process.env.TEACHER_PIN) return res.json({ configurada: true, tipo: 'pin' });
    res.json({ configurada: credencial.estaConfigurada(), tipo: credencial.tipo() });
  });

  router.post('/auth/configurar', (req, res) => {
    if (process.env.TEACHER_PIN || credencial.estaConfigurada()) {
      return res.status(409).json({ error: 'La credencial ya esta configurada.' });
    }

    if (!esPeticionLocal(req.ip)) {
      return res.status(403).json({
        error: 'La credencial se da de alta desde la laptop del profesor, en http://localhost:' +
          (req.socket.localPort || 3001)
      });
    }

    try {
      const { tipo, valor } = req.body || {};
      credencial.configurar({ tipo, valor });
      res.status(201).json({ configurada: true, tipo });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // ==========================================
  // SESSIONS
  // ==========================================

  // List all sessions
  router.get('/sessions', exigirProfesor, (req, res) => {
    try {
      const sessions = db.prepare(`
        SELECT s.*, 
          (SELECT COUNT(*) FROM attendances a WHERE a.session_id = s.id) as attendance_count,
          (SELECT COUNT(*) FROM students st WHERE st.group_id = s.group_id) as total_students
        FROM sessions s
        ORDER BY s.created_at DESC
      `).all();
      res.json(sessions.map(sinLlave));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Create a new session
  router.post('/sessions', exigirProfesor, (req, res) => {
    try {
      const { subject, group_id, rotation_interval = 8, late_threshold_minutes = 15 } = req.body;
      if (!subject || !group_id) {
        return res.status(400).json({ error: 'Materia y grupo son obligatorios.' });
      }

      const id = 'SES-' + crypto.randomBytes(4).toString('hex').toUpperCase();
      const secret_key = crypto.randomBytes(16).toString('hex');
      const date = new Date().toISOString().split('T')[0];

      const stmt = db.prepare(`
        INSERT INTO sessions (id, subject, group_id, date, secret_key, is_active, rotation_interval, late_threshold_minutes)
        VALUES (?, ?, ?, ?, ?, 1, ?, ?)
      `);
      stmt.run(id, subject, group_id, date, secret_key, Number(rotation_interval), Number(late_threshold_minutes));

      const newSession = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
      res.status(201).json(sinLlave(newSession));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get session details with real-time attendances and absent list
  router.get('/sessions/:id', exigirProfesor, (req, res) => {
    try {
      const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(req.params.id);
      if (!session) {
        return res.status(404).json({ error: 'Sesión no encontrada.' });
      }

      const attendances = db.prepare(`
        SELECT a.*, st.name as registered_name
        FROM attendances a
        LEFT JOIN students st ON a.matricula = st.matricula
        WHERE a.session_id = ?
        ORDER BY a.timestamp DESC
      `).all(session.id);

      const allGroupStudents = db.prepare(`
        SELECT * FROM students WHERE group_id = ? ORDER BY name ASC
      `).all(session.group_id);

      const attendedMatriculas = new Set(attendances.map(a => a.matricula));
      const absents = allGroupStudents.filter(st => !attendedMatriculas.has(st.matricula));

      res.json({
        session: sinLlave(session),
        attendances,
        absents,
        totalGroup: allGroupStudents.length,
        totalAttended: attendances.length
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Toggle active status (close or reopen session)
  router.patch('/sessions/:id/status', exigirProfesor, (req, res) => {
    try {
      const { is_active } = req.body;
      const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(req.params.id);
      if (!session) return res.status(404).json({ error: 'Sesión no encontrada.' });

      db.prepare('UPDATE sessions SET is_active = ? WHERE id = ?').run(is_active ? 1 : 0, session.id);
      
      io.to(`session:${session.id}`).emit('session_status_changed', {
        sessionId: session.id,
        is_active: !!is_active
      });

      res.json({ success: true, is_active: !!is_active });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ==========================================
  // ATTENDANCES (SCAN & MANUAL)
  // ==========================================

  // Student Scan Verification
  router.post('/attendances/scan', (req, res) => {
    try {
      const { token, matricula, name, device_fingerprint } = req.body;

      if (!token || !matricula) {
        return res.status(400).json({ error: 'Token y matrícula son requeridos.' });
      }

      const cleanMatricula = matricula.trim();
      const parts = token.split('.');
      if (parts.length !== 3) {
        return res.status(400).json({ error: 'Formato de código QR inválido.' });
      }

      const sessionId = parts[0];
      const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId);

      if (!session) {
        return res.status(404).json({ error: 'La sesión no existe.' });
      }

      if (!session.is_active) {
        return res.status(400).json({ error: 'La toma de asistencia para esta clase ya fue cerrada por el profesor.' });
      }

      // Validate cryptographic rotating token
      const isValid = validateSessionToken(token, session.id, session.secret_key, session.rotation_interval);
      if (!isValid) {
        return res.status(400).json({
          error: 'El código QR ha expirado o no es válido. Por favor escanea el QR actual proyectado en pantalla.'
        });
      }

      // Check if already registered in this session
      const existing = db.prepare('SELECT * FROM attendances WHERE session_id = ? AND matricula = ?').get(session.id, cleanMatricula);
      if (existing) {
        return res.status(409).json({
          message: 'Ya habías registrado tu asistencia para esta sesión.',
          alreadyRegistered: true,
          attendance: existing
        });
      }

      // Un dispositivo solo puede registrar una matricula por sesion, para que
      // nadie pase lista por sus companeros desde el mismo telefono.
      if (device_fingerprint) {
        const usoPrevio = db.prepare(`
          SELECT matricula, name FROM attendances
          WHERE session_id = ? AND device_fingerprint = ? AND matricula != ?
        `).get(session.id, device_fingerprint, cleanMatricula);

        if (usoPrevio) {
          io.to(`session:${session.id}`).emit('device_blocked', {
            sessionId: session.id,
            matriculaBloqueada: cleanMatricula,
            matriculaOriginal: usoPrevio.matricula,
            nombreOriginal: usoPrevio.name,
            timestamp: new Date().toISOString()
          });

          return res.status(403).json({
            error: `Este dispositivo ya registro la asistencia de la matricula ${usoPrevio.matricula} en esta clase. Cada alumno debe escanear desde su propio telefono.`,
            deviceBlocked: true
          });
        }
      }

      // Lookup student name in roster or use provided name
      let student = db.prepare('SELECT * FROM students WHERE matricula = ?').get(cleanMatricula);
      let studentName = name?.trim() || (student ? student.name : `Alumno ${cleanMatricula}`);

      // If student is not in DB, auto-register them
      if (!student) {
        try {
          db.prepare('INSERT INTO students (matricula, name, group_id) VALUES (?, ?, ?)').run(cleanMatricula, studentName, session.group_id);
        } catch (e) {
          // ignore unique constraint if raced
        }
      } else if (name && student.name !== name.trim()) {
        // update name if updated
        studentName = student.name;
      }

      // Determine punctual vs late
      const sessionCreatedAt = new Date(session.created_at).getTime();
      const now = Date.now();
      const elapsedMinutes = (now - sessionCreatedAt) / (1000 * 60);
      const status = elapsedMinutes > (session.late_threshold_minutes || 15) ? 'late' : 'present';

      const insertStmt = db.prepare(`
        INSERT INTO attendances (session_id, matricula, name, status, device_fingerprint)
        VALUES (?, ?, ?, ?, ?)
      `);
      const info = insertStmt.run(session.id, cleanMatricula, studentName, status, device_fingerprint || null);

      const newAttendance = db.prepare('SELECT * FROM attendances WHERE id = ?').get(info.lastInsertRowid);

      // Espejo en disco, por si el profesor nunca descarga el Excel.
      registroCsv.anexar(session, {
        matricula: cleanMatricula,
        nombre: studentName,
        estado: status,
        hora: horaLocal()
      });

      // Emit real-time notification to teacher dashboard
      io.to(`session:${session.id}`).emit('new_attendance', {
        attendance: newAttendance,
        studentName,
        matricula: cleanMatricula,
        status,
        timestamp: newAttendance.timestamp
      });

      res.status(201).json({
        success: true,
        message: '¡Asistencia registrada correctamente!',
        attendance: newAttendance,
        studentName
      });
    } catch (err) {
      if (err.message.includes('UNIQUE constraint failed')) {
        return res.status(409).json({ error: 'Esta matrícula ya registró asistencia en esta clase.' });
      }
      res.status(500).json({ error: err.message });
    }
  });

  // Teacher Manual Check-in / Toggle
  router.post('/attendances/manual', exigirProfesor, (req, res) => {
    try {
      const { session_id, matricula, name, status = 'present' } = req.body;
      if (!session_id || !matricula) {
        return res.status(400).json({ error: 'ID de sesión y matrícula requeridos.' });
      }

      const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(session_id);
      if (!session) return res.status(404).json({ error: 'Sesión no encontrada.' });

      let student = db.prepare('SELECT * FROM students WHERE matricula = ?').get(matricula);
      const studentName = student ? student.name : (name || `Alumno ${matricula}`);

      // Check if already present
      const existing = db.prepare('SELECT * FROM attendances WHERE session_id = ? AND matricula = ?').get(session_id, matricula);

      let record;
      if (existing) {
        db.prepare('UPDATE attendances SET status = ? WHERE id = ?').run(status, existing.id);
        record = db.prepare('SELECT * FROM attendances WHERE id = ?').get(existing.id);
      } else {
        const info = db.prepare(`
          INSERT INTO attendances (session_id, matricula, name, status)
          VALUES (?, ?, ?, ?)
        `).run(session_id, matricula, studentName, status);
        record = db.prepare('SELECT * FROM attendances WHERE id = ?').get(info.lastInsertRowid);
      }

      registroCsv.anexar(session, {
        matricula,
        nombre: studentName,
        estado: record.status,
        hora: horaLocal()
      });

      io.to(`session:${session_id}`).emit('attendance_updated', {
        attendance: record,
        session_id
      });

      res.json({ success: true, attendance: record });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Delete attendance
  router.delete('/attendances/:id', exigirProfesor, (req, res) => {
    try {
      const attendance = db.prepare('SELECT * FROM attendances WHERE id = ?').get(req.params.id);
      if (!attendance) return res.status(404).json({ error: 'Registro no encontrado.' });

      db.prepare('DELETE FROM attendances WHERE id = ?').run(attendance.id);

      // El CSV solo anexa: la baja se registra como una linea mas, para que el
      // archivo cuente la historia completa de lo que paso en la clase.
      const sesionDeLaBaja = db.prepare('SELECT * FROM sessions WHERE id = ?').get(attendance.session_id);
      if (sesionDeLaBaja) {
        registroCsv.anexar(sesionDeLaBaja, {
          matricula: attendance.matricula,
          nombre: attendance.name,
          estado: 'baja',
          hora: horaLocal()
        });
      }

      io.to(`session:${attendance.session_id}`).emit('attendance_deleted', {
        id: attendance.id,
        session_id: attendance.session_id,
        matricula: attendance.matricula
      });

      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ==========================================
  // EXPORT TO EXCEL (.xlsx)
  // ==========================================
  router.get('/sessions/:id/export-excel', exigirProfesor, (req, res) => {
    try {
      const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(req.params.id);
      if (!session) return res.status(404).json({ error: 'Sesión no encontrada.' });

      const allStudents = db.prepare('SELECT * FROM students WHERE group_id = ? ORDER BY name ASC').all(session.group_id);
      const attendances = db.prepare('SELECT * FROM attendances WHERE session_id = ?').all(session.id);

      const attendanceMap = new Map();
      attendances.forEach(a => attendanceMap.set(a.matricula, a));

      // Build data rows
      const rows = allStudents.map((st, idx) => {
        const att = attendanceMap.get(st.matricula);
        let estado = 'FALTA';
        let hora = '-';

        if (att) {
          if (att.status === 'present') estado = 'PRESENTE';
          else if (att.status === 'late') estado = 'RETARDO';
          else if (att.status === 'manual') estado = 'PRESENTE (MANUAL)';
          else estado = att.status.toUpperCase();
          
          hora = new Date(att.timestamp).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        }

        return {
          'No.': idx + 1,
          'Matrícula': st.matricula,
          'Nombre del Alumno': st.name,
          'Grupo': st.group_id,
          'Estado': estado,
          'Hora de Registro': hora,
          'Fecha': session.date
        };
      });

      // Also append any registered student not initially in roster
      attendances.forEach(att => {
        const found = allStudents.some(s => s.matricula === att.matricula);
        if (!found) {
          rows.push({
            'No.': rows.length + 1,
            'Matrícula': att.matricula,
            'Nombre del Alumno': att.name,
            'Grupo': session.group_id,
            'Estado': att.status.toUpperCase(),
            'Hora de Registro': new Date(att.timestamp).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            'Fecha': session.date
          });
        }
      });

      const worksheet = XLSX.utils.json_to_sheet(rows);

      // Auto-fit column widths
      const colWidths = [
        { wch: 6 },
        { wch: 15 },
        { wch: 32 },
        { wch: 12 },
        { wch: 18 },
        { wch: 20 },
        { wch: 14 }
      ];
      worksheet['!cols'] = colWidths;

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Asistencia');

      const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
      const filename = `Asistencia_${session.subject.replace(/[^a-zA-Z0-9]/g, '_')}_${session.date}.xlsx`;

      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.send(buffer)
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ==========================================
  // STUDENTS MANAGEMENT
  // ==========================================
  router.get('/students', exigirProfesor, (req, res) => {
    try {
      const { group_id } = req.query;
      let students;
      if (group_id) {
        students = db.prepare('SELECT * FROM students WHERE group_id = ? ORDER BY name ASC').all(group_id);
      } else {
        students = db.prepare('SELECT * FROM students ORDER BY group_id, name ASC').all();
      }
      res.json(students);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/students', exigirProfesor, (req, res) => {
    try {
      const { matricula, name, group_id = 'Grupo 1', email } = req.body;
      if (!matricula || !name) return res.status(400).json({ error: 'Matrícula y nombre requeridos.' });

      db.prepare('INSERT INTO students (matricula, name, group_id, email) VALUES (?, ?, ?, ?)').run(matricula.trim(), name.trim(), group_id, email || null);
      const student = db.prepare('SELECT * FROM students WHERE matricula = ?').get(matricula.trim());
      res.status(201).json(student);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Bulk import students for a group
  router.post('/students/bulk', exigirProfesor, (req, res) => {
    try {
      const { group_id, students } = req.body;
      if (!group_id || !Array.isArray(students)) {
        return res.status(400).json({ error: 'Grupo y lista de alumnos requeridos.' });
      }

      const insertOrUpdate = db.prepare(`
        INSERT INTO students (matricula, name, group_id)
        VALUES (?, ?, ?)
        ON CONFLICT(matricula) DO UPDATE SET name = excluded.name, group_id = excluded.group_id
      `);

      const insertMany = db.transaction((list) => {
        let count = 0;
        for (const st of list) {
          if (st.matricula && st.name) {
            insertOrUpdate.run(String(st.matricula).trim(), String(st.name).trim(), group_id);
            count++;
          }
        }
        return count;
      });

      const totalImported = insertMany(students);
      res.json({ success: true, count: totalImported });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Overview stats across all sessions
  router.get('/stats/overview', exigirProfesor, (req, res) => {
    try {
      const totalSessions = db.prepare('SELECT COUNT(*) as c FROM sessions').get().c;
      const totalStudents = db.prepare('SELECT COUNT(*) as c FROM students').get().c;
      const totalAttendances = db.prepare('SELECT COUNT(*) as c FROM attendances').get().c;
      
      const recentSessions = db.prepare(`
        SELECT s.*, 
          (SELECT COUNT(*) FROM attendances a WHERE a.session_id = s.id) as attendance_count
        FROM sessions s 
        ORDER BY s.created_at DESC 
        LIMIT 10
      `).all();

      res.json({
        totalSessions,
        totalStudents,
        totalAttendances,
        recentSessions: recentSessions.map(sinLlave)
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Lookup student by matricula
  router.get('/students/:matricula', (req, res) => {
    try {
      const student = db.prepare('SELECT * FROM students WHERE matricula = ?').get(req.params.matricula.trim());
      if (!student) return res.status(404).json({ error: 'Alumno no encontrado en el padrón.' });
      res.json(student);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get network IP info for QR code URL generation
  router.get('/network-info', exigirProfesor, (req, res) => {
    const localIp = getLocalIp();
    const allIps = getAllValidIps();
    // El puerto sale del socket de esta misma peticion: el servidor sirve el
    // cliente compilado, asi que la direccion por la que entro el profesor es
    // la misma que debe llevar el QR. Nada de puertos escritos en duro.
    const port = req.socket.localPort;
    const host = localIp === 'localhost' ? 'localhost' : localIp;
    res.json({
      localIp,
      allIps,
      port,
      fullBaseUrl: `http://${host}:${port}`
    });
  });

  // ==========================================
  // REPORTE ACUMULADO DEL GRUPO
  // ==========================================
  router.get('/reports/attendance', exigirProfesor, (req, res) => {
    try {
      const { group_id, desde, hasta } = req.query;
      if (!group_id) {
        return res.status(400).json({ error: 'Falta indicar el grupo (group_id).' });
      }

      res.json(construirReporte(db, { grupo: group_id, desde, hasta }));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/reports/attendance/export-excel', exigirProfesor, (req, res) => {
    try {
      const { group_id, desde, hasta } = req.query;
      if (!group_id) {
        return res.status(400).json({ error: 'Falta indicar el grupo (group_id).' });
      }

      const reporte = construirReporte(db, { grupo: group_id, desde, hasta });

      const filas = reporte.alumnos.map((alumno, idx) => ({
        'No.': idx + 1,
        'Matrícula': alumno.matricula,
        'Nombre del Alumno': alumno.nombre,
        'Clases Tomadas': reporte.totalSesiones,
        'Asistencias': alumno.asistencias,
        'Retardos': alumno.retardos,
        'Faltas': alumno.faltas,
        '% Asistencia': alumno.porcentaje === null ? 'Sin clases' : `${alumno.porcentaje}%`
      }));

      const worksheet = XLSX.utils.json_to_sheet(filas);
      worksheet['!cols'] = [
        { wch: 6 }, { wch: 15 }, { wch: 32 }, { wch: 14 },
        { wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 14 }
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Acumulado');

      const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
      const periodo = [reporte.desde, reporte.hasta].filter(Boolean).join('_a_') || 'sin_clases';
      const filename = `Acumulado_${String(group_id).replace(/[^a-zA-Z0-9]/g, '_')}_${periodo}.xlsx`;

      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.send(buffer)
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}
