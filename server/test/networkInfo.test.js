import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { crearServidorDePrueba } from './helpers/servidorDePrueba.js';

const PIN = '482913';

describe('El QR anuncia el puerto donde de verdad escucha el servidor', () => {
  let servidor;
  let puertoReal;

  before(async () => {
    process.env.TEACHER_PIN = PIN;
    servidor = await crearServidorDePrueba();
    puertoReal = Number(new URL(servidor.baseUrl).port);
  });

  after(async () => {
    await servidor.cerrar();
    delete process.env.TEACHER_PIN;
  });

  test('devuelve el puerto real y no el 5173 de Vite', async () => {
    const res = await servidor.pedir('/api/network-info', { headers: { 'x-teacher-pin': PIN } });
    const info = await res.json();

    assert.equal(res.status, 200);
    assert.equal(info.port, puertoReal);
  });

  test('la URL del QR lleva ese mismo puerto', async () => {
    const res = await servidor.pedir('/api/network-info', { headers: { 'x-teacher-pin': PIN } });
    const info = await res.json();

    assert.match(info.fullBaseUrl, new RegExp(`:${puertoReal}$`));
  });
});
