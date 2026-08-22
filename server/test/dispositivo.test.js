import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { crearServidorDePrueba, sembrarSesion, sembrarAlumno } from './helpers/servidorDePrueba.js';
import { generateSessionToken } from '../src/tokenManager.js';

describe('Un dispositivo, una matricula por sesion', () => {
  let servidor;

  before(async () => {
    servidor = await crearServidorDePrueba();
  });

  after(async () => {
    await servidor.cerrar();
  });

  beforeEach(() => {
    servidor.db.exec('DELETE FROM attendances; DELETE FROM sessions;');
    servidor.emitidos.length = 0;
  });

  function escanear(sesion, matricula, huella) {
    const { token } = generateSessionToken(sesion.id, sesion.secreto, sesion.intervalo);
    return servidor.pedir('/api/attendances/scan', {
      method: 'POST',
      body: JSON.stringify({ token, matricula, device_fingerprint: huella })
    });
  }

  test('rechaza que un mismo dispositivo registre una segunda matricula', async () => {
    const sesion = sembrarSesion(servidor.db);
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza');
    sembrarAlumno(servidor.db, '315565402', 'Valeria Gomez');

    const primera = await escanear(sesion, '315565401', 'dispositivo-de-carlos');
    assert.equal(primera.status, 201);

    const segunda = await escanear(sesion, '315565402', 'dispositivo-de-carlos');
    assert.equal(segunda.status, 403);

    const cuerpo = await segunda.json();
    assert.match(cuerpo.error, /dispositivo/i);
  });

  test('no guarda la asistencia del segundo intento', async () => {
    const sesion = sembrarSesion(servidor.db);
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza');
    sembrarAlumno(servidor.db, '315565402', 'Valeria Gomez');

    await escanear(sesion, '315565401', 'dispositivo-de-carlos');
    await escanear(sesion, '315565402', 'dispositivo-de-carlos');

    const registradas = servidor.db
      .prepare('SELECT matricula FROM attendances WHERE session_id = ?')
      .all(sesion.id);

    assert.deepEqual(registradas.map((r) => r.matricula), ['315565401']);
  });

  test('avisa al profesor del intento bloqueado', async () => {
    const sesion = sembrarSesion(servidor.db);
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza');
    sembrarAlumno(servidor.db, '315565402', 'Valeria Gomez');

    await escanear(sesion, '315565401', 'dispositivo-de-carlos');
    servidor.emitidos.length = 0;
    await escanear(sesion, '315565402', 'dispositivo-de-carlos');

    const alerta = servidor.emitidos.find((e) => e.evento === 'device_blocked');
    assert.ok(alerta, 'se esperaba un evento device_blocked para el profesor');
    assert.equal(alerta.sala, `session:${sesion.id}`);
    assert.equal(alerta.payload.matriculaBloqueada, '315565402');
    assert.equal(alerta.payload.matriculaOriginal, '315565401');
  });

  test('deja que la misma matricula reintente desde su propio dispositivo', async () => {
    const sesion = sembrarSesion(servidor.db);
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza');

    await escanear(sesion, '315565401', 'dispositivo-de-carlos');
    const reintento = await escanear(sesion, '315565401', 'dispositivo-de-carlos');

    assert.equal(reintento.status, 409);
    const cuerpo = await reintento.json();
    assert.equal(cuerpo.alreadyRegistered, true);
  });

  test('permite a dos alumnos con dispositivos distintos', async () => {
    const sesion = sembrarSesion(servidor.db);
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza');
    sembrarAlumno(servidor.db, '315565402', 'Valeria Gomez');

    const carlos = await escanear(sesion, '315565401', 'dispositivo-de-carlos');
    const valeria = await escanear(sesion, '315565402', 'dispositivo-de-valeria');

    assert.equal(carlos.status, 201);
    assert.equal(valeria.status, 201);
  });

  test('el bloqueo es por sesion, no permanente', async () => {
    const primera = sembrarSesion(servidor.db);
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza');
    await escanear(primera, '315565401', 'dispositivo-prestado');

    // Al dia siguiente, otra clase: el mismo telefono debe poder usarse.
    const segunda = sembrarSesion(servidor.db);
    sembrarAlumno(servidor.db, '315565402', 'Valeria Gomez');
    const otraClase = await escanear(segunda, '315565402', 'dispositivo-prestado');

    assert.equal(otraClase.status, 201);
  });

  test('sin huella no bloquea, porque no hay nada que comparar', async () => {
    const sesion = sembrarSesion(servidor.db);
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza');
    sembrarAlumno(servidor.db, '315565402', 'Valeria Gomez');

    const primera = await escanear(sesion, '315565401', undefined);
    const segunda = await escanear(sesion, '315565402', undefined);

    assert.equal(primera.status, 201);
    assert.equal(segunda.status, 201);
  });
});
