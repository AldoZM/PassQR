import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { consejoDeInstalacion } from '../src/consejoDeInstalacion.js';

/**
 * better-sqlite3 es un modulo nativo. Cuando no hay binario listo para la
 * version de Node instalada, npm intenta compilarlo y falla con un muro de
 * errores de node-gyp y del compilador de C++. Paso de verdad en Windows con
 * Node 24 y better-sqlite3 11: "Could not find any Visual Studio installation
 * to use". Ese texto no le dice nada a un profesor a punto de dar clase.
 */
describe('Cuando falla la instalacion, el consejo es accionable', () => {
  test('en macOS manda instalar las herramientas de Xcode', () => {
    const consejo = consejoDeInstalacion('darwin');

    assert.match(consejo, /xcode-select --install/);
    assert.doesNotMatch(consejo, /Visual Studio/);
  });

  test('en Windows manda instalar el workload de C++', () => {
    const consejo = consejoDeInstalacion('win32');

    assert.match(consejo, /Visual Studio/);
    assert.match(consejo, /C\+\+/);
    assert.doesNotMatch(consejo, /xcode-select/);
  });

  test('siempre ofrece la salida facil: una version de Node con binario listo', () => {
    for (const plataforma of ['darwin', 'win32', 'linux']) {
      assert.match(consejoDeInstalacion(plataforma), /Node/, `falta el consejo de Node en ${plataforma}`);
    }
  });

  test('en una plataforma desconocida no se queda callado', () => {
    assert.ok(consejoDeInstalacion('sunos').length > 0);
  });
});
