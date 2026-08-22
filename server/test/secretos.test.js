import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { crearServidorDePrueba, sembrarSesion, sembrarAlumno } from './helpers/servidorDePrueba.js';
import { generateSessionToken } from '../src/tokenManager.js';

/**
 * La llave HMAC de una sesion es lo unico que impide falsificar el QR.
 * Si algun endpoint la devuelve, cualquiera puede generar tokens validos
 * desde su casa y el anti-fraude deja de existir.
 */
describe('La llave secreta de la sesion nunca sale de la API', () => {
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

  test('no aparece al crear la sesion', async () => {
    const res = await servidor.pedir('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });

    const cuerpo = await res.json();
    assert.equal(res.status, 201);
    assert.ok(cuerpo.id, 'debe devolver el id de la sesion');
    assert.equal(cuerpo.secret_key, undefined);
  });

  test('no aparece al listar las sesiones', async () => {
    sembrarSesion(servidor.db);

    const cuerpo = await (await servidor.pedir('/api/sessions')).json();

    assert.equal(cuerpo.length, 1);
    assert.equal(cuerpo[0].secret_key, undefined);
    assert.ok(cuerpo[0].subject, 'el resto de los datos si debe seguir llegando');
  });

  test('no aparece al consultar el detalle de una sesion', async () => {
    const sesion = sembrarSesion(servidor.db);

    const cuerpo = await (await servidor.pedir(`/api/sessions/${sesion.id}`)).json();

    assert.equal(cuerpo.session.secret_key, undefined);
    assert.equal(cuerpo.session.id, sesion.id);
  });

  test('no aparece en las estadisticas generales', async () => {
    sembrarSesion(servidor.db);

    const cuerpo = await (await servidor.pedir('/api/stats/overview')).json();

    for (const sesion of cuerpo.recentSessions) {
      assert.equal(sesion.secret_key, undefined);
    }
  });

  test('no queda rastro de la llave en ninguna respuesta', async () => {
    const sesion = sembrarSesion(servidor.db);

    const rutas = ['/api/sessions', `/api/sessions/${sesion.id}`, '/api/stats/overview'];
    for (const ruta of rutas) {
      const texto = await (await servidor.pedir(ruta)).text();
      assert.ok(
        !texto.includes(sesion.secreto),
        `la llave se filtro en ${ruta}`
      );
    }
  });

  test('el servidor sigue validando los tokens que el mismo genera', async () => {
    const sesion = sembrarSesion(servidor.db);
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza Hernández');
    const { token } = generateSessionToken(sesion.id, sesion.secreto, sesion.intervalo);

    const res = await servidor.pedir('/api/attendances/scan', {
      method: 'POST',
      body: JSON.stringify({ token, matricula: '315565401', device_fingerprint: 'telefono-de-carlos' })
    });

    assert.equal(res.status, 201);
  });
});
