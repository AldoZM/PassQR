import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';

/**
 * Levanta la API real contra una base SQLite temporal y un io falso que
 * captura los eventos emitidos, para poder afirmar sobre ellos.
 *
 * Debe llamarse ANTES de importar db.js, porque la ruta de la base se lee
 * al momento de importar el modulo.
 */
let carpetaGlobal = null;

export async function crearServidorDePrueba({ ipPublica = null, descubrirIp } = {}) {
  if (!carpetaGlobal) {
    carpetaGlobal = fs.mkdtempSync(path.join(os.tmpdir(), 'passqr-test-'));
    process.env.ATTENDANCE_DB_PATH = path.join(carpetaGlobal, 'prueba.db');
    // Igual que con la base: el CSV de las pruebas jamas debe caer en la carpeta
    // registros/ del profesor, que lleva asistencias reales.
    process.env.PASSQR_CSV_DIR = path.join(carpetaGlobal, 'registros');
    process.env.PASSQR_CREDENCIAL_PATH = path.join(carpetaGlobal, 'credencial.json');
  }
  const carpeta = carpetaGlobal;

  const { createApiRouter } = await import('../../src/routes/api.js');
  const { default: db } = await import('../../src/db.js');
  const { registroCsv } = await import('../../src/registroCsv.js');
  const { credencial } = await import('../../src/credencial.js');

  // Red de seguridad del CSV: si apunta fuera de la carpeta temporal, abortamos.
  const rutaCsvDePrueba = registroCsv.rutaDe({ date: '2000-01-01', group_id: 'x', subject: 'y' });
  if (!path.resolve(rutaCsvDePrueba).startsWith(path.resolve(carpeta))) {
    throw new Error(`Las pruebas escribirian el CSV fuera de la carpeta temporal: ${rutaCsvDePrueba}`);
  }

  // Red de seguridad: si por lo que sea la base abierta no es la temporal,
  // abortamos antes de que una prueba toque los datos reales del profesor.
  if (path.resolve(db.name) !== path.resolve(process.env.ATTENDANCE_DB_PATH)) {
    throw new Error(
      `Las pruebas abrieron la base equivocada: ${db.name}. Se esperaba ${process.env.ATTENDANCE_DB_PATH}.`
    );
  }

  const emitidos = [];
  const io = {
    to: (sala) => ({
      emit: (evento, payload) => emitidos.push({ sala, evento, payload })
    })
  };

  const app = express();
  app.use(express.json());
  app.use('/api', createApiRouter(io, { descubrirIp: descubrirIp || (async () => ipPublica) }));

  const servidor = app.listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${servidor.address().port}`;

  return {
    db,
    emitidos,
    baseUrl,
    carpetaCsv: process.env.PASSQR_CSV_DIR,
    credencial,
    pedir: (ruta, opciones = {}) => fetch(`${baseUrl}${ruta}`, {
      ...opciones,
      headers: {
        ...(opciones.body ? { 'Content-Type': 'application/json' } : {}),
        ...opciones.headers
      }
    }),
    cerrar: async () => {
      await new Promise((resolve) => servidor.close(resolve));
    }
  };
}

/** Inserta una sesion activa directamente en la base, sin pasar por la API. */
export function sembrarSesion(db, { grupo = 'Grupo 1', intervalo = 8, activa = 1 } = {}) {
  const id = 'SES-' + crypto.randomBytes(4).toString('hex').toUpperCase();
  const secreto = crypto.randomBytes(16).toString('hex');
  db.prepare(`
    INSERT INTO sessions (id, subject, group_id, date, secret_key, is_active, rotation_interval, late_threshold_minutes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, 'Calculo', grupo, new Date().toISOString().split('T')[0], secreto, activa, intervalo, 15);

  return { id, secreto, intervalo, grupo };
}

/** Inserta un alumno en el padron. */
export function sembrarAlumno(db, matricula, nombre, grupo = 'Grupo 1') {
  db.prepare('INSERT OR REPLACE INTO students (matricula, name, group_id) VALUES (?, ?, ?)')
    .run(matricula, nombre, grupo);
}
