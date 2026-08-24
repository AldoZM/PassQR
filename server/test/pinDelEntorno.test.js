import test, { describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { pinEsValido } from '../src/pinProfesor.js';

/**
 * TEACHER_PIN es la valvula de escape para desplegar sin disco: si esta
 * definido, manda sobre la credencial que el profesor guarda en archivo.
 */
describe('PIN de profesor tomado del entorno', () => {
  beforeEach(() => { process.env.TEACHER_PIN = '482913'; });
  afterEach(() => { delete process.env.TEACHER_PIN; });

  test('acepta el PIN exacto', () => {
    assert.equal(pinEsValido('482913'), true);
  });

  test('rechaza el PIN equivocado del mismo largo', () => {
    assert.equal(pinEsValido('000000'), false);
  });

  test('rechaza un PIN de otro largo sin reventar en la comparacion', () => {
    assert.equal(pinEsValido('48291'), false);
    assert.equal(pinEsValido('4829133'), false);
  });

  test('rechaza lo vacio y lo ausente', () => {
    assert.equal(pinEsValido(''), false);
    assert.equal(pinEsValido(undefined), false);
    assert.equal(pinEsValido(null), false);
  });

  test('sin TEACHER_PIN definido no acepta nada', () => {
    delete process.env.TEACHER_PIN;

    assert.equal(pinEsValido('482913'), false);
    assert.equal(pinEsValido(''), false);
  });
});
