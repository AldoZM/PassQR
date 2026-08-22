import test, { describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { asegurarPinProfesor } from '../src/pinProfesor.js';

describe('asegurarPinProfesor', () => {
  let carpeta;
  let rutaEnv;

  beforeEach(() => {
    carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'passqr-pin-'));
    rutaEnv = path.join(carpeta, '.env');
    delete process.env.TEACHER_PIN;
  });

  afterEach(() => {
    fs.rmSync(carpeta, { recursive: true, force: true });
    delete process.env.TEACHER_PIN;
  });

  test('respeta el PIN que ya venga en el entorno', () => {
    process.env.TEACHER_PIN = '112233';

    const pin = asegurarPinProfesor({ rutaEnv });

    assert.equal(pin, '112233');
    assert.equal(fs.existsSync(rutaEnv), false, 'no debe escribir nada si ya hay PIN');
  });

  test('genera un PIN de 6 digitos en el primer arranque', () => {
    const pin = asegurarPinProfesor({ rutaEnv });

    assert.match(pin, /^\d{6}$/);
    assert.equal(process.env.TEACHER_PIN, pin);
    assert.match(fs.readFileSync(rutaEnv, 'utf8'), new RegExp(`TEACHER_PIN=${pin}`));
  });

  test('genera PINes distintos en instalaciones distintas', () => {
    const primero = asegurarPinProfesor({ rutaEnv });
    delete process.env.TEACHER_PIN;
    fs.rmSync(rutaEnv);
    const segundo = asegurarPinProfesor({ rutaEnv });

    assert.notEqual(primero, segundo);
  });

  test('agrega el PIN a un .env existente sin borrar lo que ya tenia', () => {
    fs.writeFileSync(rutaEnv, 'PORT=3001\n', 'utf8');

    const pin = asegurarPinProfesor({ rutaEnv });

    const contenido = fs.readFileSync(rutaEnv, 'utf8');
    assert.match(contenido, /PORT=3001/);
    assert.match(contenido, new RegExp(`TEACHER_PIN=${pin}`));
  });

  test('no reemplaza un PIN ya escrito en el .env', () => {
    fs.writeFileSync(rutaEnv, 'TEACHER_PIN=445566\n', 'utf8');

    const pin = asegurarPinProfesor({ rutaEnv });

    assert.equal(pin, '445566');
    assert.equal(fs.readFileSync(rutaEnv, 'utf8').match(/TEACHER_PIN/g).length, 1);
  });
});
