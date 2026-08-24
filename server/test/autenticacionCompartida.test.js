import test, { describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { crearAlmacenCredencial } from '../src/credencial.js';
import { crearVerificador } from '../src/autenticacion.js';

/**
 * Una sola funcion decide quien es el profesor. Existe porque la API y el
 * WebSocket la comprobaban por su cuenta: al cambiar la credencial se
 * actualizo la API y el socket se quedo atras, y el QR dejo de cargar.
 */
describe('Quien es el profesor se decide en un solo lugar', () => {
  let carpeta;
  let almacen;
  let verificar;

  beforeEach(() => {
    delete process.env.TEACHER_PIN;
    carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'passqr-auth-'));
    almacen = crearAlmacenCredencial({ ruta: path.join(carpeta, 'credencial.json') });
    verificar = crearVerificador({ credencial: almacen });
  });

  afterEach(() => {
    delete process.env.TEACHER_PIN;
    fs.rmSync(carpeta, { recursive: true, force: true });
  });

  test('sin nada configurado, no hay credencial ni pasa nadie', () => {
    assert.equal(verificar.hayCredencial(), false);
    assert.equal(verificar.esValida('lo que sea'), false);
  });

  test('acepta la contrasena que el profesor eligio', () => {
    almacen.configurar({ tipo: 'contrasena', valor: 'calculo-2026' });

    assert.equal(verificar.hayCredencial(), true);
    assert.equal(verificar.esValida('calculo-2026'), true);
    assert.equal(verificar.esValida('otra-cosa-larga'), false);
  });

  test('acepta el PIN que el profesor eligio', () => {
    almacen.configurar({ tipo: 'pin', valor: '135790' });

    assert.equal(verificar.esValida('135790'), true);
    assert.equal(verificar.esValida('000000'), false);
  });

  test('TEACHER_PIN del entorno manda sobre el archivo', () => {
    almacen.configurar({ tipo: 'pin', valor: '135790' });
    process.env.TEACHER_PIN = '999999';

    assert.equal(verificar.esValida('999999'), true);
    assert.equal(verificar.esValida('135790'), false, 'el archivo no debe colarse cuando manda el entorno');
  });

  test('con TEACHER_PIN pero sin archivo, hay credencial igual', () => {
    process.env.TEACHER_PIN = '999999';

    assert.equal(verificar.hayCredencial(), true);
    assert.equal(verificar.esValida('999999'), true);
  });

  test('lo vacio y lo ausente nunca pasan', () => {
    almacen.configurar({ tipo: 'pin', valor: '135790' });

    assert.equal(verificar.esValida(''), false);
    assert.equal(verificar.esValida(undefined), false);
    assert.equal(verificar.esValida(null), false);
  });
});
