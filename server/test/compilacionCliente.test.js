import test, { describe, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { necesitaCompilar } from '../src/compilacionCliente.js';

const HACE_UNA_HORA = new Date(Date.now() - 3600_000);
const HACE_UN_MINUTO = new Date(Date.now() - 60_000);

let carpeta;
let rutaCliente;

function escribir(relativa, contenido, fecha) {
  const destino = path.join(rutaCliente, relativa);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, contenido);
  if (fecha) fs.utimesSync(destino, fecha, fecha);
}

describe('Decidir si hay que recompilar el cliente antes de arrancar', () => {
  beforeEach(() => {
    carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'passqr-build-'));
    rutaCliente = path.join(carpeta, 'client');
    escribir('src/App.jsx', 'export default () => null;', HACE_UNA_HORA);
    escribir('package.json', '{"name":"client"}', HACE_UNA_HORA);
  });

  after(() => {
    fs.rmSync(carpeta, { recursive: true, force: true });
  });

  test('hay que compilar si no existe la carpeta dist', () => {
    assert.equal(necesitaCompilar({ rutaCliente }), true);
  });

  test('hay que compilar si dist existe pero le falta el index.html', () => {
    fs.mkdirSync(path.join(rutaCliente, 'dist'));

    assert.equal(necesitaCompilar({ rutaCliente }), true);
  });

  test('no hay que compilar si el build es mas nuevo que las fuentes', () => {
    escribir('dist/index.html', '<!doctype html>', HACE_UN_MINUTO);

    assert.equal(necesitaCompilar({ rutaCliente }), false);
  });

  test('hay que compilar si toque una fuente despues del ultimo build', () => {
    escribir('dist/index.html', '<!doctype html>', HACE_UN_MINUTO);
    escribir('src/App.jsx', 'export default () => "cambiado";', new Date());

    assert.equal(necesitaCompilar({ rutaCliente }), true);
  });

  test('hay que compilar si cambiaron las dependencias del cliente', () => {
    escribir('dist/index.html', '<!doctype html>', HACE_UN_MINUTO);
    escribir('package.json', '{"name":"client","dependencies":{}}', new Date());

    assert.equal(necesitaCompilar({ rutaCliente }), true);
  });

  test('no mira dentro de node_modules, que siempre trae fechas recientes', () => {
    escribir('dist/index.html', '<!doctype html>', HACE_UN_MINUTO);
    escribir('node_modules/vite/index.js', 'module.exports = {};', new Date());

    assert.equal(necesitaCompilar({ rutaCliente }), false);
  });
});
