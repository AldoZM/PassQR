import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { crearServidorDePrueba } from './helpers/servidorDePrueba.js';

const PIN = '482913';

describe('La sesion guarda la IP publica del salon', () => {
  let servidor;

  before(async () => {
    // Mismo camino que networkInfo.test.js: la credencial sale del entorno.
    process.env.TEACHER_PIN = PIN;
    servidor = await crearServidorDePrueba({ ipPublica: '132.248.10.5' });
  });

  after(async () => {
    await servidor.cerrar();
    delete process.env.TEACHER_PIN;
  });

  beforeEach(() => {
    servidor.db.exec('DELETE FROM attendances; DELETE FROM sessions;');
  });

  function crearSesion() {
    return servidor.pedir('/api/sessions', {
      method: 'POST',
      headers: { 'x-teacher-pin': PIN },
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });
  }

  test('la guarda al crear la clase', async () => {
    const respuesta = await crearSesion();
    assert.equal(respuesta.status, 201);

    const { id } = await respuesta.json();
    const fila = servidor.db.prepare('SELECT ip_referencia FROM sessions WHERE id = ?').get(id);
    assert.equal(fila.ip_referencia, '132.248.10.5');
  });

  test('nunca sale en la respuesta, igual que la llave HMAC', async () => {
    const cuerpo = await (await crearSesion()).json();
    assert.equal(cuerpo.ip_referencia, undefined);
    assert.equal(cuerpo.secret_key, undefined);
  });
});

describe('Sin IP publica no hay cerca', () => {
  let servidor;

  before(async () => {
    process.env.TEACHER_PIN = PIN;
    servidor = await crearServidorDePrueba({ ipPublica: null });
  });

  after(async () => {
    await servidor.cerrar();
    delete process.env.TEACHER_PIN;
  });

  test('la sesion queda con ip_referencia en null', async () => {
    const respuesta = await servidor.pedir('/api/sessions', {
      method: 'POST',
      headers: { 'x-teacher-pin': PIN },
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });

    const { id } = await respuesta.json();
    const fila = servidor.db.prepare('SELECT ip_referencia FROM sessions WHERE id = ?').get(id);
    assert.equal(fila.ip_referencia, null);
  });
});
