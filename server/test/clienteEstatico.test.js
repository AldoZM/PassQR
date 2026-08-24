import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { montarClienteEstatico } from '../src/clienteEstatico.js';

/**
 * Levanta un Express con una ruta de API y el cliente estatico montado
 * encima, que es exactamente el orden que usa src/index.js.
 */
async function levantar(rutaDist) {
  const app = express();
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  montarClienteEstatico(app, { rutaDist });

  const servidor = app.listen(0);
  await new Promise((resolve) => servidor.once('listening', resolve));

  return {
    baseUrl: `http://127.0.0.1:${servidor.address().port}`,
    cerrar: () => new Promise((resolve) => servidor.close(resolve))
  };
}

describe('El servidor sirve el cliente compilado en su mismo puerto', () => {
  let carpeta;
  let rutaDist;

  before(() => {
    carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'passqr-dist-'));
    rutaDist = path.join(carpeta, 'dist');
    fs.mkdirSync(path.join(rutaDist, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(rutaDist, 'index.html'), '<!doctype html><title>PassQR</title>');
    fs.writeFileSync(path.join(rutaDist, 'assets', 'app.js'), 'console.log("passqr");');
  });

  after(() => {
    fs.rmSync(carpeta, { recursive: true, force: true });
  });

  test('sirve el index.html en la raiz', async () => {
    const servidor = await levantar(rutaDist);

    const res = await fetch(servidor.baseUrl + '/');
    const cuerpo = await res.text();

    assert.equal(res.status, 200);
    assert.match(cuerpo, /PassQR/);
    await servidor.cerrar();
  });

  test('sirve los assets compilados', async () => {
    const servidor = await levantar(rutaDist);

    const res = await fetch(servidor.baseUrl + '/assets/app.js');

    assert.equal(res.status, 200);
    assert.match(await res.text(), /passqr/);
    await servidor.cerrar();
  });

  test('devuelve el index.html en las rutas del cliente, para que el enlace del QR abra', async () => {
    const servidor = await levantar(rutaDist);

    const res = await fetch(servidor.baseUrl + '/?token=ABC123');
    const otra = await fetch(servidor.baseUrl + '/asistencia');

    assert.equal(res.status, 200);
    assert.equal(otra.status, 200);
    assert.match(await otra.text(), /PassQR/);
    await servidor.cerrar();
  });

  test('no se traga las rutas de la API', async () => {
    const servidor = await levantar(rutaDist);

    const salud = await fetch(servidor.baseUrl + '/api/health');
    const inexistente = await fetch(servidor.baseUrl + '/api/no-existe');

    assert.equal(salud.status, 200);
    assert.deepEqual(await salud.json(), { status: 'ok' });
    // Una ruta de API que no existe es 404, nunca el index.html del cliente.
    assert.equal(inexistente.status, 404);
    assert.doesNotMatch(await inexistente.text(), /PassQR/);
    await servidor.cerrar();
  });

  test('sin compilar, explica como compilar en vez de dar un error crudo', async () => {
    const servidor = await levantar(path.join(carpeta, 'no-compilado'));

    const res = await fetch(servidor.baseUrl + '/');
    const cuerpo = await res.text();

    assert.equal(res.status, 503);
    assert.match(cuerpo, /npm run build/);
    await servidor.cerrar();
  });
});
