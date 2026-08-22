import test, { describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { obtenerHuellaDispositivo, CLAVE_HUELLA } from '../src/services/device.js';

/** localStorage falso, con opcion de fallar como lo hace el modo privado. */
function almacenFalso({ falla = false } = {}) {
  const datos = new Map();
  return {
    datos,
    getItem: (k) => {
      if (falla) throw new DOMException('acceso denegado');
      return datos.has(k) ? datos.get(k) : null;
    },
    setItem: (k, v) => {
      if (falla) throw new DOMException('acceso denegado');
      datos.set(k, String(v));
    },
    removeItem: (k) => datos.delete(k)
  };
}

describe('obtenerHuellaDispositivo', () => {
  beforeEach(() => {
    globalThis.localStorage = almacenFalso();
  });

  test('genera una huella y la guarda en el navegador', () => {
    const huella = obtenerHuellaDispositivo();

    assert.ok(huella, 'debe devolver una huella');
    assert.equal(globalThis.localStorage.datos.get(CLAVE_HUELLA), huella);
  });

  test('devuelve la misma huella en llamadas posteriores', () => {
    const primera = obtenerHuellaDispositivo();
    const segunda = obtenerHuellaDispositivo();

    assert.equal(primera, segunda);
  });

  test('dos navegadores distintos obtienen huellas distintas', () => {
    const celularDeCarlos = obtenerHuellaDispositivo();

    globalThis.localStorage = almacenFalso(); // otro navegador, otro almacen
    const celularDeValeria = obtenerHuellaDispositivo();

    assert.notEqual(celularDeCarlos, celularDeValeria);
  });

  test('la huella no depende del modelo del telefono', () => {
    // Dos alumnos con el mismo celular y la misma pantalla deben diferir,
    // que es justo lo que fallaba con la huella basada en userAgent.
    const mismoUserAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)';
    Object.defineProperty(globalThis, 'navigator', {
      value: { userAgent: mismoUserAgent },
      configurable: true
    });
    Object.defineProperty(globalThis, 'screen', {
      value: { width: 390 },
      configurable: true
    });

    const alumnoUno = obtenerHuellaDispositivo();
    globalThis.localStorage = almacenFalso();
    const alumnoDos = obtenerHuellaDispositivo();

    assert.notEqual(alumnoUno, alumnoDos);
  });

  test('no revienta si el navegador bloquea el almacenamiento', () => {
    globalThis.localStorage = almacenFalso({ falla: true });

    const huella = obtenerHuellaDispositivo();

    assert.ok(huella, 'debe devolver una huella temporal aunque no pueda guardarla');
    assert.equal(obtenerHuellaDispositivo(), huella, 'y mantenerla mientras dure la pagina');
  });
});
