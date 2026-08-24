import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { crearServidorDePrueba, sembrarSesion } from './helpers/servidorDePrueba.js';

/**
 * Antes el PIN se generaba solo y quedaba escrito en server/.env: el profesor
 * tenia que ir a buscarlo a un archivo. Ahora lo elige el, desde el navegador,
 * la primera vez que abre el panel.
 */
describe('Alta de la credencial en el primer arranque', () => {
  let servidor;

  before(async () => {
    delete process.env.TEACHER_PIN;
    servidor = await crearServidorDePrueba();
  });

  after(async () => {
    await servidor.cerrar();
  });

  beforeEach(() => {
    servidor.db.exec('DELETE FROM attendances; DELETE FROM sessions;');
    servidor.credencial.borrar();
  });

  test('el estado es publico: el panel necesita saber si hay que dar de alta', async () => {
    const res = await servidor.pedir('/api/auth/estado');

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { configurada: false, tipo: null });
  });

  test('el profesor da de alta un PIN y queda configurado', async () => {
    const res = await servidor.pedir('/api/auth/configurar', {
      method: 'POST',
      body: JSON.stringify({ tipo: 'pin', valor: '135790' })
    });

    assert.equal(res.status, 201);
    const estado = await (await servidor.pedir('/api/auth/estado')).json();
    assert.deepEqual(estado, { configurada: true, tipo: 'pin' });
  });

  test('el profesor puede elegir contrasena en lugar de PIN', async () => {
    const res = await servidor.pedir('/api/auth/configurar', {
      method: 'POST',
      body: JSON.stringify({ tipo: 'contrasena', valor: 'calculo-2026' })
    });

    assert.equal(res.status, 201);
    const estado = await (await servidor.pedir('/api/auth/estado')).json();
    assert.equal(estado.tipo, 'contrasena');
  });

  test('con la credencial recien creada ya se puede operar la clase', async () => {
    await servidor.pedir('/api/auth/configurar', {
      method: 'POST',
      body: JSON.stringify({ tipo: 'contrasena', valor: 'calculo-2026' })
    });

    const res = await servidor.pedir('/api/sessions', {
      method: 'POST',
      headers: { 'x-teacher-pin': 'calculo-2026' },
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });

    assert.equal(res.status, 201);
  });

  test('la credencial equivocada sigue sin entrar', async () => {
    await servidor.pedir('/api/auth/configurar', {
      method: 'POST',
      body: JSON.stringify({ tipo: 'pin', valor: '135790' })
    });

    const res = await servidor.pedir('/api/sessions', {
      method: 'POST',
      headers: { 'x-teacher-pin': '999999' },
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });

    assert.equal(res.status, 401);
  });

  test('nadie puede pisar la credencial de otro: el alta solo funciona una vez', async () => {
    await servidor.pedir('/api/auth/configurar', {
      method: 'POST',
      body: JSON.stringify({ tipo: 'pin', valor: '135790' })
    });

    const intruso = await servidor.pedir('/api/auth/configurar', {
      method: 'POST',
      body: JSON.stringify({ tipo: 'pin', valor: '666666' })
    });

    assert.equal(intruso.status, 409);
    const res = await servidor.pedir('/api/sessions', {
      method: 'POST',
      headers: { 'x-teacher-pin': '135790' },
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });
    assert.equal(res.status, 201);
  });

  test('explica por que rechaza un PIN mal formado, sin dejarlo a medias', async () => {
    const res = await servidor.pedir('/api/auth/configurar', {
      method: 'POST',
      body: JSON.stringify({ tipo: 'pin', valor: '12' })
    });

    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /6 digitos/);
    const estado = await (await servidor.pedir('/api/auth/estado')).json();
    assert.equal(estado.configurada, false);
  });

  test('mientras no haya credencial, las rutas del profesor no se abren solas', async () => {
    const res = await servidor.pedir('/api/sessions', { headers: { 'x-teacher-pin': '' } });

    assert.equal(res.status, 503);
  });
});
