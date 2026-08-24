import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { crearServidorDePrueba, sembrarSesion, sembrarAlumno } from './helpers/servidorDePrueba.js';
import { generateSessionToken } from '../src/tokenManager.js';

const PIN = '482913';

describe('Solo el profesor puede operar la clase', () => {
  let servidor;

  before(async () => {
    servidor = await crearServidorDePrueba();
  });

  after(async () => {
    await servidor.cerrar();
    delete process.env.TEACHER_PIN;
  });

  beforeEach(() => {
    servidor.db.exec('DELETE FROM attendances; DELETE FROM sessions;');
    servidor.emitidos.length = 0;
    process.env.TEACHER_PIN = PIN;
  });

  const comoProfesor = (ruta, opciones = {}) =>
    servidor.pedir(ruta, { ...opciones, headers: { ...opciones.headers, 'x-teacher-pin': PIN } });

  test('rechaza crear una clase sin PIN', async () => {
    const res = await servidor.pedir('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });

    assert.equal(res.status, 401);
  });

  test('rechaza crear una clase con el PIN equivocado', async () => {
    const res = await servidor.pedir('/api/sessions', {
      method: 'POST',
      headers: { 'x-teacher-pin': '000000' },
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });

    assert.equal(res.status, 401);
  });

  test('deja crear la clase con el PIN correcto', async () => {
    const res = await comoProfesor('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });

    assert.equal(res.status, 201);
  });

  test('protege todas las rutas del profesor', async () => {
    const sesion = sembrarSesion(servidor.db);
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza Hernández');

    const rutasProtegidas = [
      ['GET', '/api/sessions'],
      ['GET', `/api/sessions/${sesion.id}`],
      ['GET', `/api/sessions/${sesion.id}/export-excel`],
      ['PATCH', `/api/sessions/${sesion.id}/status`, { is_active: 0 }],
      ['POST', '/api/attendances/manual', { session_id: sesion.id, matricula: '315565401' }],
      ['DELETE', '/api/attendances/1'],
      ['GET', '/api/students'],
      ['POST', '/api/students', { matricula: '999', name: 'Intruso' }],
      ['POST', '/api/students/bulk', { group_id: 'Grupo 1', students: [] }],
      ['GET', '/api/stats/overview'],
      ['GET', '/api/network-info']
    ];

    for (const [metodo, ruta, cuerpo] of rutasProtegidas) {
      const res = await servidor.pedir(ruta, {
        method: metodo,
        ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {})
      });
      assert.equal(res.status, 401, `${metodo} ${ruta} deberia exigir PIN`);
    }
  });

  test('el alumno puede registrar asistencia sin PIN', async () => {
    const sesion = sembrarSesion(servidor.db);
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza Hernández');
    const { token } = generateSessionToken(sesion.id, sesion.secreto, sesion.intervalo);

    const res = await servidor.pedir('/api/attendances/scan', {
      method: 'POST',
      body: JSON.stringify({ token, matricula: '315565401', device_fingerprint: 'telefono-de-carlos' })
    });

    assert.equal(res.status, 201);
  });

  test('el alumno puede consultar su propio nombre sin PIN', async () => {
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza Hernández');

    const res = await servidor.pedir('/api/students/315565401');

    assert.equal(res.status, 200);
  });

  test('el Excel acepta el PIN por query, porque se descarga sin encabezados', async () => {
    const sesion = sembrarSesion(servidor.db);

    const sinPin = await servidor.pedir(`/api/sessions/${sesion.id}/export-excel`);
    assert.equal(sinPin.status, 401);

    const conPin = await servidor.pedir(`/api/sessions/${sesion.id}/export-excel?pin=${PIN}`);
    assert.equal(conPin.status, 200);
    assert.match(conPin.headers.get('content-type'), /spreadsheet/);
  });

  test('no confunde un PIN mas corto con el correcto', async () => {
    const res = await servidor.pedir('/api/sessions', {
      method: 'POST',
      headers: { 'x-teacher-pin': PIN.slice(0, 3) },
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });

    assert.equal(res.status, 401);
  });

  test('si el servidor no tiene credencial configurada, no deja pasar a nadie', async () => {
    delete process.env.TEACHER_PIN;

    const res = await servidor.pedir('/api/sessions');
    const cuerpo = await res.json();

    // Cerrado, no abierto: sin credencial las rutas del profesor no se
    // vuelven publicas, y el cuerpo le dice al panel que toca darla de alta.
    assert.equal(res.status, 503);
    assert.equal(cuerpo.credencialPendiente, true);
  });
});
