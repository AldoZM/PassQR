import test, { describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { guardarPin, obtenerPin, borrarPin, CLAVE_PIN } from '../src/services/auth.js';

function almacenFalso({ falla = false } = {}) {
  const datos = new Map();
  return {
    datos,
    getItem: (k) => { if (falla) throw new Error('bloqueado'); return datos.has(k) ? datos.get(k) : null; },
    setItem: (k, v) => { if (falla) throw new Error('bloqueado'); datos.set(k, String(v)); },
    removeItem: (k) => { if (falla) throw new Error('bloqueado'); datos.delete(k); }
  };
}

describe('PIN del profesor en el navegador', () => {
  beforeEach(() => {
    globalThis.localStorage = almacenFalso();
  });

  test('no hay PIN antes de que el profesor lo escriba', () => {
    assert.equal(obtenerPin(), null);
  });

  test('guarda el PIN y lo devuelve despues', () => {
    guardarPin('482913');

    assert.equal(obtenerPin(), '482913');
    assert.equal(globalThis.localStorage.datos.get(CLAVE_PIN), '482913');
  });

  test('recorta los espacios que el profesor teclee de mas', () => {
    guardarPin('  482913  ');

    assert.equal(obtenerPin(), '482913');
  });

  test('borrarPin lo olvida, para cuando el servidor responde 401', () => {
    guardarPin('482913');

    borrarPin();

    assert.equal(obtenerPin(), null);
  });

  test('no revienta si el navegador bloquea el almacenamiento', () => {
    globalThis.localStorage = almacenFalso({ falla: true });

    assert.doesNotThrow(() => guardarPin('482913'));
    assert.doesNotThrow(() => borrarPin());
    assert.equal(obtenerPin(), null);
  });
});
