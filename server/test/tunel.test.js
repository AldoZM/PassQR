import test, { describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirTunel, cerrarTunel } from '../src/tunel.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const FALSO = path.join(AQUI, 'helpers', 'cloudflaredFalso.js');

/**
 * El binario real no se toca: las pruebas lanzan un script de Node que imita
 * su salida. Asi corren igual en Windows, macOS y Linux, y sin internet.
 */
function conElFalso(modo, extra = {}) {
  return abrirTunel({
    puerto: 3001,
    comando: process.execPath,
    argumentos: [FALSO, modo],
    timeoutMs: 3000,
    ...extra
  });
}

describe('El tunel publico', () => {
  afterEach(() => cerrarTunel());

  test('devuelve la URL que imprime cloudflared', async () => {
    const tunel = await conElFalso('url');
    assert.equal(tunel.url, 'https://prueba-passqr.trycloudflare.com');
  });

  test('falla si la URL no aparece antes del tiempo limite', async () => {
    await assert.rejects(
      () => conElFalso('mudo', { timeoutMs: 300 }),
      /no anuncio ninguna URL/
    );
  });

  test('falla si el proceso muere antes de anunciar nada', async () => {
    await assert.rejects(() => conElFalso('muere'), /termino/);
  });

  test('cerrar dos veces no revienta', async () => {
    await conElFalso('url');
    cerrarTunel();
    cerrarTunel();
  });
});
