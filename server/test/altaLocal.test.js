import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { esPeticionLocal } from '../src/routes/api.js';

/**
 * El alta de credencial solo se acepta desde la laptop del profesor. Sin esto,
 * en el salon gana quien llegue primero y un alumno podria quedarse con la
 * credencial de la clase.
 */
describe('Solo la laptop del profesor puede dar de alta la credencial', () => {
  test('acepta las direcciones locales, incluida la forma IPv6 mapeada de Node', () => {
    assert.equal(esPeticionLocal('127.0.0.1'), true);
    assert.equal(esPeticionLocal('::1'), true);
    assert.equal(esPeticionLocal('::ffff:127.0.0.1'), true);
  });

  test('rechaza a cualquiera de la red del salon', () => {
    assert.equal(esPeticionLocal('192.168.100.55'), false);
    assert.equal(esPeticionLocal('::ffff:192.168.100.55'), false);
    assert.equal(esPeticionLocal('10.0.0.9'), false);
  });

  test('rechaza direcciones que solo se parecen a la local', () => {
    assert.equal(esPeticionLocal('127.0.0.1.evil.com'), false);
    assert.equal(esPeticionLocal('1127.0.0.1'), false);
  });

  test('sin direccion, no pasa', () => {
    assert.equal(esPeticionLocal(undefined), false);
    assert.equal(esPeticionLocal(''), false);
  });
});
