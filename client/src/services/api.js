import { io } from 'socket.io-client';
import { obtenerPin, borrarPin } from './auth';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || (window.location.port === '5173' ? `http://${window.location.hostname}:3001` : window.location.origin);

export const socket = io(BACKEND_URL, {
  autoConnect: true,
  transports: ['websocket', 'polling']
});

/** El panel distingue este error para volver a pedir el PIN. */
export class ErrorDeAutenticacion extends Error {
  constructor(mensaje, { sinPinEnServidor = false } = {}) {
    super(mensaje);
    this.name = 'ErrorDeAutenticacion';
    this.esDeAutenticacion = true;
    this.sinPinEnServidor = sinPinEnServidor;
  }
}

function construirQueryReporte(groupId, { desde, hasta } = {}) {
  const query = new URLSearchParams({ group_id: groupId });
  if (desde) query.set('desde', desde);
  if (hasta) query.set('hasta', hasta);
  return query.toString();
}

async function leerError(res, mensajePorDefecto) {
  try {
    const cuerpo = await res.json();
    return cuerpo.error || mensajePorDefecto;
  } catch {
    return mensajePorDefecto;
  }
}

/** Peticion a una ruta protegida: agrega el PIN y traduce el 401 y el 503. */
async function pedirComoProfesor(ruta, opciones = {}, mensajePorDefecto = 'Error en la petición') {
  const res = await fetch(`${BACKEND_URL}${ruta}`, {
    ...opciones,
    headers: {
      ...(opciones.body ? { 'Content-Type': 'application/json' } : {}),
      ...(obtenerPin() ? { 'x-teacher-pin': obtenerPin() } : {}),
      ...opciones.headers
    }
  });

  if (res.status === 401) {
    borrarPin();
    throw new ErrorDeAutenticacion('PIN de profesor incorrecto o no ingresado.');
  }

  if (res.status === 503) {
    throw new ErrorDeAutenticacion(await leerError(res, 'El servidor no tiene PIN configurado.'), {
      sinPinEnServidor: true
    });
  }

  if (!res.ok) {
    throw new Error(await leerError(res, mensajePorDefecto));
  }

  return res.json();
}

export const api = {
  /**
   * Estado de la credencial. Es publica a proposito: el panel necesita saber
   * si toca darla de alta antes de poder pedir nada protegido.
   */
  getEstadoAuth: async () => {
    const res = await fetch(`${BACKEND_URL}/api/auth/estado`);
    if (!res.ok) throw new Error('No se pudo consultar el estado de la credencial');
    return res.json();
  },

  /** Alta de la credencial en el primer arranque. Solo funciona una vez. */
  configurarCredencial: async ({ tipo, valor }) => {
    const res = await fetch(`${BACKEND_URL}/api/auth/configurar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipo, valor })
    });
    if (!res.ok) throw new Error(await leerError(res, 'No se pudo crear la credencial'));
    return res.json();
  },

  // Sessions
  getSessions: () => pedirComoProfesor('/api/sessions', {}, 'Error al obtener sesiones'),

  createSession: (data) => pedirComoProfesor(
    '/api/sessions',
    { method: 'POST', body: JSON.stringify(data) },
    'Error al crear sesión'
  ),

  getSessionDetails: (sessionId) => pedirComoProfesor(
    `/api/sessions/${sessionId}`,
    {},
    'Error al obtener detalles de la sesión'
  ),

  toggleSessionStatus: (sessionId, isActive) => pedirComoProfesor(
    `/api/sessions/${sessionId}/status`,
    { method: 'PATCH', body: JSON.stringify({ is_active: isActive }) },
    'Error al cambiar estado de la sesión'
  ),

  // Student Scan (publica: el alumno no tiene PIN)
  scanAttendance: async ({ token, matricula, name, deviceFingerprint }) => {
    const res = await fetch(`${BACKEND_URL}/api/attendances/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        matricula,
        name,
        device_fingerprint: deviceFingerprint
      })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Error al registrar asistencia');
    }
    return data;
  },

  /**
   * Consulta publica de un solo alumno, para que la vista del alumno
   * autocomplete su nombre. No usa /api/students, que exige PIN y le
   * entregaria el padron completo del grupo.
   */
  getStudentByMatricula: async (matricula) => {
    const res = await fetch(`${BACKEND_URL}/api/students/${encodeURIComponent(String(matricula).trim())}`);
    if (!res.ok) return null;
    return res.json();
  },

  // Manual Attendance
  manualAttendance: (data) => pedirComoProfesor(
    '/api/attendances/manual',
    { method: 'POST', body: JSON.stringify(data) },
    'Error al registrar asistencia manual'
  ),

  deleteAttendance: (attendanceId) => pedirComoProfesor(
    `/api/attendances/${attendanceId}`,
    { method: 'DELETE' },
    'Error al eliminar registro'
  ),

  // Students
  getStudents: (groupId) => pedirComoProfesor(
    groupId ? `/api/students?group_id=${groupId}` : '/api/students',
    {},
    'Error al obtener alumnos'
  ),

  bulkImportStudents: (groupId, students) => pedirComoProfesor(
    '/api/students/bulk',
    { method: 'POST', body: JSON.stringify({ group_id: groupId, students }) },
    'Error al importar lista de alumnos'
  ),

  getOverviewStats: () => pedirComoProfesor('/api/stats/overview', {}, 'Error al obtener estadísticas'),

  // Reporte acumulado del grupo
  getAttendanceReport: (groupId, { desde, hasta } = {}) => pedirComoProfesor(
    `/api/reports/attendance?${construirQueryReporte(groupId, { desde, hasta })}`,
    {},
    'Error al obtener el reporte acumulado'
  ),

  getReportExportUrl: (groupId, { desde, hasta } = {}) => {
    const pin = obtenerPin();
    const query = construirQueryReporte(groupId, { desde, hasta });
    return `${BACKEND_URL}/api/reports/attendance/export-excel?${query}${pin ? `&pin=${encodeURIComponent(pin)}` : ''}`;
  },

  /**
   * El Excel se abre con window.open, que no puede mandar encabezados,
   * asi que el PIN viaja en la URL. Por eso el servidor lo acepta por query.
   */
  getExportUrl: (sessionId) => {
    const pin = obtenerPin();
    const query = pin ? `?pin=${encodeURIComponent(pin)}` : '';
    return `${BACKEND_URL}/api/sessions/${sessionId}/export-excel${query}`;
  },

  getNetworkInfo: async () => {
    try {
      return await pedirComoProfesor('/api/network-info', {}, 'Error al obtener network info');
    } catch {
      return { fullBaseUrl: window.location.origin };
    }
  }
};
