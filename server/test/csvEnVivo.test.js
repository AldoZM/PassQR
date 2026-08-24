import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { crearServidorDePrueba, sembrarSesion, sembrarAlumno } from './helpers/servidorDePrueba.js';
import { generateSessionToken } from '../src/tokenManager.js';

const PIN = '482913';

/**
 * El profesor no siempre se acuerda de descargar el Excel, y la laptop del
 * salon se apaga sola. El CSV se escribe conforme cada alumno pasa lista, de
 * modo que el registro exista en disco aunque nadie descargue nada.
 */
describe('La asistencia queda en el CSV en cuanto ocurre', () => {
  let servidor;

  before(async () => {
    process.env.TEACHER_PIN = PIN;
    servidor = await crearServidorDePrueba();
  });

  after(async () => {
    await servidor.cerrar();
    delete process.env.TEACHER_PIN;
  });

  beforeEach(() => {
    servidor.db.exec('DELETE FROM attendances; DELETE FROM sessions;');
    fs.rmSync(servidor.carpetaCsv, { recursive: true, force: true });
  });

  const comoProfesor = (ruta, opciones = {}) =>
    servidor.pedir(ruta, { ...opciones, headers: { ...opciones.headers, 'x-teacher-pin': PIN } });

  /** Contenido del unico CSV escrito hasta ahora. */
  function csvEscrito() {
    const archivos = fs.readdirSync(servidor.carpetaCsv);
    assert.equal(archivos.length, 1, `se esperaba un solo CSV, hay: ${archivos.join(', ')}`);
    return fs.readFileSync(`${servidor.carpetaCsv}/${archivos[0]}`, 'utf8');
  }

  test('escribe la linea del alumno que escanea el QR', async () => {
    const sesion = sembrarSesion(servidor.db);
    sembrarAlumno(servidor.db, '315565432', 'Ana Ruiz');
    const { token } = generateSessionToken(sesion.id, sesion.secreto, sesion.intervalo);

    const res = await servidor.pedir('/api/attendances/scan', {
      method: 'POST',
      body: JSON.stringify({ token, matricula: '315565432', device_fingerprint: 'aparato-1' })
    });

    assert.equal(res.status, 201);
    const contenido = csvEscrito();
    assert.match(contenido, /matricula,nombre,estado,hora,fecha/);
    assert.match(contenido, /315565432,Ana Ruiz,PRESENTE,\d{2}:\d{2}:\d{2},\d{4}-\d{2}-\d{2}/);
  });

  test('escribe tambien el pase manual del profesor', async () => {
    const sesion = sembrarSesion(servidor.db);
    sembrarAlumno(servidor.db, '999', 'Sin Bateria');

    const res = await comoProfesor('/api/attendances/manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sesion.id, matricula: '999', status: 'manual' })
    });

    assert.equal(res.status, 200);
    assert.match(csvEscrito(), /999,Sin Bateria,MANUAL,/);
  });

  test('una baja se anexa como linea nueva, sin borrar el historial del archivo', async () => {
    const sesion = sembrarSesion(servidor.db);
    sembrarAlumno(servidor.db, '111', 'Ana Ruiz');
    const { token } = generateSessionToken(sesion.id, sesion.secreto, sesion.intervalo);
    await servidor.pedir('/api/attendances/scan', {
      method: 'POST',
      body: JSON.stringify({ token, matricula: '111', device_fingerprint: 'aparato-1' })
    });
    const registro = servidor.db.prepare('SELECT id FROM attendances WHERE matricula = ?').get('111');

    const res = await comoProfesor(`/api/attendances/${registro.id}`, { method: 'DELETE' });

    assert.equal(res.status, 200);
    const lineas = csvEscrito().trim().split('\n');
    assert.equal(lineas.length, 3, 'encabezado + alta + baja');
    assert.match(lineas[1], /,PRESENTE,/);
    assert.match(lineas[2], /111,Ana Ruiz,BAJA,/);
  });

  test('un escaneo rechazado no ensucia el archivo', async () => {
    const sesion = sembrarSesion(servidor.db);
    sembrarAlumno(servidor.db, '222', 'Tramposo');

    const res = await servidor.pedir('/api/attendances/scan', {
      method: 'POST',
      body: JSON.stringify({ token: `${sesion.id}.99.firmafalsa`, matricula: '222', device_fingerprint: 'x' })
    });

    assert.equal(res.status, 400);
    const archivos = fs.existsSync(servidor.carpetaCsv) ? fs.readdirSync(servidor.carpetaCsv) : [];
    assert.equal(archivos.length, 0);
  });
});
