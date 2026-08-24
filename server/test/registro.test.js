import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { crearRegistro, nivelDeRegistro } from '../src/registro.js';

/**
 * Cuando node:test corre un archivo, stdout ES el canal por el que el proceso
 * hijo le habla al padre. Cualquier console.log del codigo bajo prueba compite
 * con ese protocolo y, bajo carga, lo corrompe:
 * "Unable to deserialize cloned data". Por eso el registro se calla solo
 * dentro del runner.
 */
describe('El registro no compite con el canal del runner de pruebas', () => {
  function consolaFalsa() {
    const lineas = [];
    return {
      lineas,
      log: (...a) => lineas.push(['log', ...a]),
      warn: (...a) => lineas.push(['warn', ...a]),
      error: (...a) => lineas.push(['error', ...a])
    };
  }

  test('en un arranque normal registra al nivel info', () => {
    assert.equal(nivelDeRegistro({}), 'info');
  });

  test('dentro del runner de pruebas se calla solo', () => {
    assert.equal(nivelDeRegistro({ NODE_TEST_CONTEXT: 'child-v8' }), 'silencio');
  });

  test('PASSQR_LOG manda sobre la deteccion automatica', () => {
    assert.equal(nivelDeRegistro({ NODE_TEST_CONTEXT: 'child-v8', PASSQR_LOG: 'info' }), 'info');
  });

  test('no escribe una sola linea cuando esta en silencio', () => {
    const consola = consolaFalsa();
    const registro = crearRegistro({ env: { PASSQR_LOG: 'silencio' }, consola });

    registro.info('conectado');
    registro.aviso('sin PIN');
    registro.error('trono');

    assert.deepEqual(consola.lineas, []);
  });

  test('el nivel error deja pasar los errores pero no el ruido', () => {
    const consola = consolaFalsa();
    const registro = crearRegistro({ env: { PASSQR_LOG: 'error' }, consola });

    registro.info('conectado');
    registro.error('trono');

    assert.deepEqual(consola.lineas, [['error', 'trono']]);
  });

  test('en info escribe todo por el canal que le toca', () => {
    const consola = consolaFalsa();
    const registro = crearRegistro({ env: {}, consola });

    registro.info('conectado');
    registro.aviso('sin PIN');
    registro.error('trono');

    assert.deepEqual(consola.lineas, [
      ['log', 'conectado'],
      ['warn', 'sin PIN'],
      ['error', 'trono']
    ]);
  });
});
