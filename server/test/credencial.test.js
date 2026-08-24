import test, { describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { crearAlmacenCredencial } from '../src/credencial.js';

let carpeta;
let almacen;
let ruta;

/**
 * El PIN ya no se autogenera a espaldas del profesor: lo elige el, y elige
 * tambien de que tipo. Lo que se guarda es un hash con sal, nunca el valor.
 */
describe('La credencial del profesor la elige el profesor', () => {
  beforeEach(() => {
    carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'passqr-cred-'));
    ruta = path.join(carpeta, 'credencial.json');
    almacen = crearAlmacenCredencial({ ruta });
  });

  afterEach(() => {
    fs.rmSync(carpeta, { recursive: true, force: true });
  });

  test('en el primer arranque no hay credencial', () => {
    assert.equal(almacen.estaConfigurada(), false);
  });

  test('el profesor puede elegir un PIN de 6 digitos', () => {
    almacen.configurar({ tipo: 'pin', valor: '135790' });

    assert.equal(almacen.estaConfigurada(), true);
    assert.equal(almacen.tipo(), 'pin');
  });

  test('el profesor puede elegir una contrasena en vez de un PIN', () => {
    almacen.configurar({ tipo: 'contrasena', valor: 'calculo-2026' });

    assert.equal(almacen.estaConfigurada(), true);
    assert.equal(almacen.tipo(), 'contrasena');
  });

  test('rechaza un PIN que no sean 6 digitos', () => {
    assert.throws(() => almacen.configurar({ tipo: 'pin', valor: '123' }), /6 digitos/);
    assert.throws(() => almacen.configurar({ tipo: 'pin', valor: 'abcdef' }), /6 digitos/);
    assert.equal(almacen.estaConfigurada(), false);
  });

  test('rechaza una contrasena de menos de 8 caracteres', () => {
    assert.throws(() => almacen.configurar({ tipo: 'contrasena', valor: 'corta' }), /8 caracteres/);
    assert.equal(almacen.estaConfigurada(), false);
  });

  test('acepta la credencial correcta', () => {
    almacen.configurar({ tipo: 'pin', valor: '135790' });

    assert.equal(almacen.verificar('135790'), true);
  });

  test('rechaza la credencial equivocada', () => {
    almacen.configurar({ tipo: 'pin', valor: '135790' });

    assert.equal(almacen.verificar('000000'), false);
    assert.equal(almacen.verificar(''), false);
    assert.equal(almacen.verificar(undefined), false);
  });

  test('sin credencial configurada no acepta nada, ni la cadena vacia', () => {
    assert.equal(almacen.verificar(''), false);
    assert.equal(almacen.verificar('lo que sea'), false);
  });

  test('el archivo no guarda la credencial en claro', () => {
    almacen.configurar({ tipo: 'contrasena', valor: 'calculo-2026' });

    const guardado = fs.readFileSync(ruta, 'utf8');
    assert.doesNotMatch(guardado, /calculo-2026/);
    assert.match(guardado, /"hash"/);
    assert.match(guardado, /"sal"/);
  });

  test('dos credenciales iguales producen hashes distintos, porque la sal cambia', () => {
    almacen.configurar({ tipo: 'pin', valor: '135790' });
    const primera = JSON.parse(fs.readFileSync(ruta, 'utf8'));

    almacen.borrar();
    almacen.configurar({ tipo: 'pin', valor: '135790' });
    const segunda = JSON.parse(fs.readFileSync(ruta, 'utf8'));

    assert.notEqual(primera.sal, segunda.sal);
    assert.notEqual(primera.hash, segunda.hash);
  });

  test('no se puede reconfigurar por encima de una credencial existente', () => {
    almacen.configurar({ tipo: 'pin', valor: '135790' });

    assert.throws(() => almacen.configurar({ tipo: 'pin', valor: '999999' }), /ya esta configurada/);
    assert.equal(almacen.verificar('135790'), true);
  });

  test('borrar la deja lista para configurarse de nuevo, para cuando el profesor la olvide', () => {
    almacen.configurar({ tipo: 'pin', valor: '135790' });

    almacen.borrar();

    assert.equal(almacen.estaConfigurada(), false);
    almacen.configurar({ tipo: 'contrasena', valor: 'otra-clave-larga' });
    assert.equal(almacen.verificar('otra-clave-larga'), true);
  });

  test('sobrevive al reinicio: otro almacen sobre el mismo archivo la reconoce', () => {
    almacen.configurar({ tipo: 'pin', valor: '135790' });

    const despuesDeReiniciar = crearAlmacenCredencial({ ruta });

    assert.equal(despuesDeReiniciar.estaConfigurada(), true);
    assert.equal(despuesDeReiniciar.verificar('135790'), true);
  });
});
