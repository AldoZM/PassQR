import test, { describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { origenesPermitidos } from '../src/corsOrigenes.js';

describe('Que origenes acepta el servidor', () => {
  afterEach(() => {
    delete process.env.URL_PUBLICA;
  });

  test('sin tunel acepta cualquiera, porque la LAN no tiene origen fijo', () => {
    delete process.env.URL_PUBLICA;
    assert.equal(origenesPermitidos(), '*');
  });

  test('con tunel acepta solo esa URL y localhost', () => {
    process.env.URL_PUBLICA = 'https://prueba-passqr.trycloudflare.com';
    const origenes = origenesPermitidos();
    assert.ok(origenes.includes('https://prueba-passqr.trycloudflare.com'));
    assert.ok(origenes.some((o) => o.includes('localhost')));
    assert.equal(origenes.includes('*'), false);
  });
});
