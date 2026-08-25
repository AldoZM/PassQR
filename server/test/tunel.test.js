import test, { describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirTunel, cerrarTunel, hayTunelAbierto, rutaDelBinario } from '../src/tunel.js';
import fs from 'node:fs';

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

/**
 * El evento exit de un tunel ya cerrado llega tarde. Si anula la referencia
 * global sin comprobar que siga siendo suya, deja al tunel siguiente sin
 * quien lo cierre: vivo para siempre, y node --test esperandolo.
 */
describe('El exit tardio de un tunel cerrado', () => {
  afterEach(() => cerrarTunel());

  test('no deja huerfano al tunel que se abrio despues', async () => {
    await conElFalso('url');
    cerrarTunel();
    assert.equal(hayTunelAbierto(), false);

    // Tiempo para que llegue el exit del primero.
    await new Promise((listo) => setTimeout(listo, 300));

    await conElFalso('url');
    await new Promise((listo) => setTimeout(listo, 300));

    assert.equal(hayTunelAbierto(), true, 'el segundo tunel debe seguir siendo cerrable');
  });
});

/**
 * iniciar.bat e iniciar.command llaman `node scripts/arrancar.js` directo, sin
 * pasar por npm, asi que node_modules/.bin NO esta en el PATH. Un comando
 * suelto como 'cloudflared' da ENOENT y el tunel no abre nunca: justo por el
 * unico camino que usa el profesor.
 */
describe('El binario de cloudflared', () => {
  test('se resuelve por ruta absoluta y no por el PATH', () => {
    const ruta = rutaDelBinario();
    assert.ok(path.isAbsolute(ruta), `debe ser absoluta, es: ${ruta}`);
    assert.match(path.basename(ruta), /^cloudflared(\.exe)?$/);
  });

  test('la ruta apunta al paquete instalado, no a una suposicion', () => {
    const normalizada = rutaDelBinario().split(path.sep).join('/');
    assert.ok(
      normalizada.includes('node_modules/cloudflared/'),
      `debe salir del paquete instalado, es: ${normalizada}`
    );
  });

  test('el binario existe en disco', () => {
    assert.ok(fs.existsSync(rutaDelBinario()), 'hace falta correr npm install en la raiz');
  });
});
