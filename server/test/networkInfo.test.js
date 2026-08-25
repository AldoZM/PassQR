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

  test('anuncia la URL publica cuando hay tunel', async () => {
    process.env.URL_PUBLICA = 'https://prueba-passqr.trycloudflare.com';
    try {
      const respuesta = await servidor.pedir('/api/network-info', {
        headers: { 'x-teacher-pin': PIN }
      });
      const cuerpo = await respuesta.json();
      assert.equal(cuerpo.urlPublica, 'https://prueba-passqr.trycloudflare.com');
    } finally {
      delete process.env.URL_PUBLICA;
    }
  });

  test('sin tunel la URL publica es null y la LAN sigue sirviendo', async () => {
    delete process.env.URL_PUBLICA;
    const respuesta = await servidor.pedir('/api/network-info', {
      headers: { 'x-teacher-pin': PIN }
    });
    const cuerpo = await respuesta.json();
    assert.equal(cuerpo.urlPublica, null);
    assert.ok(cuerpo.localIp);
  });
});
