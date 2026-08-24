import test, { describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { crearRegistroCsv } from '../src/registroCsv.js';

const SESION = { id: 'SES-AB12', subject: 'Calculo', group_id: 'Grupo 3', date: '2026-08-23' };

let carpeta;
let csv;

function leer(ruta) {
  return fs.readFileSync(ruta, 'utf8');
}

describe('El CSV en vivo guarda la asistencia conforme ocurre', () => {
  beforeEach(() => {
    carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'passqr-csv-'));
    csv = crearRegistroCsv({ carpeta });
  });

  afterEach(() => {
    fs.rmSync(carpeta, { recursive: true, force: true });
  });

  test('nombra el archivo por fecha, grupo y materia', () => {
    const ruta = csv.rutaDe(SESION);

    assert.equal(path.basename(ruta), '2026-08-23_Grupo-3_Calculo.csv');
  });

  test('crea el archivo con encabezado y la primera asistencia', () => {
    csv.anexar(SESION, { matricula: '315565432', nombre: 'Ana Ruiz', estado: 'present', hora: '08:04:12' });

    const lineas = leer(csv.rutaDe(SESION)).trim().split('\n');
    assert.equal(lineas.length, 2);
    assert.equal(lineas[0].replace('\ufeff', ''), 'matricula,nombre,estado,hora,fecha');
    assert.equal(lineas[1], '315565432,Ana Ruiz,PRESENTE,08:04:12,2026-08-23');
  });

  test('anexa sin repetir el encabezado', () => {
    csv.anexar(SESION, { matricula: '1', nombre: 'Ana', estado: 'present', hora: '08:00:00' });
    csv.anexar(SESION, { matricula: '2', nombre: 'Luis', estado: 'late', hora: '08:21:40' });

    const lineas = leer(csv.rutaDe(SESION)).trim().split('\n');
    assert.equal(lineas.length, 3);
    assert.equal(lineas[2], '2,Luis,RETARDO,08:21:40,2026-08-23');
  });

  test('empieza con BOM para que Excel no rompa los acentos', () => {
    csv.anexar(SESION, { matricula: '1', nombre: 'José Muñoz', estado: 'present', hora: '08:00:00' });

    const contenido = leer(csv.rutaDe(SESION));
    assert.ok(contenido.startsWith('\ufeff'), 'el archivo debe empezar con BOM');
    assert.match(contenido, /José Muñoz/);
  });

  test('entrecomilla los nombres que traen coma', () => {
    csv.anexar(SESION, { matricula: '1', nombre: 'Ruiz Lopez, Ana', estado: 'present', hora: '08:00:00' });

    assert.match(leer(csv.rutaDe(SESION)), /"Ruiz Lopez, Ana"/);
  });

  test('escapa las comillas dobles duplicandolas, como manda el formato', () => {
    csv.anexar(SESION, { matricula: '1', nombre: 'Ana "La Jefa" Ruiz', estado: 'present', hora: '08:00:00' });

    assert.match(leer(csv.rutaDe(SESION)), /"Ana ""La Jefa"" Ruiz"/);
  });

  test('registra el pase manual y la baja como lineas mas, sin reescribir nada', () => {
    csv.anexar(SESION, { matricula: '1', nombre: 'Ana', estado: 'present', hora: '08:00:00' });
    csv.anexar(SESION, { matricula: '2', nombre: 'Luis', estado: 'manual', hora: '08:05:00' });
    csv.anexar(SESION, { matricula: '1', nombre: 'Ana', estado: 'baja', hora: '08:30:00' });

    const lineas = leer(csv.rutaDe(SESION)).trim().split('\n');
    assert.equal(lineas.length, 4);
    assert.match(lineas[2], /,MANUAL,/);
    assert.match(lineas[3], /,BAJA,/);
  });

  test('cada sesion tiene su propio archivo', () => {
    const otra = { ...SESION, id: 'SES-XY99', group_id: 'Grupo 7', subject: 'Algebra' };
    csv.anexar(SESION, { matricula: '1', nombre: 'Ana', estado: 'present', hora: '08:00:00' });
    csv.anexar(otra, { matricula: '9', nombre: 'Beto', estado: 'present', hora: '10:00:00' });

    assert.match(leer(csv.rutaDe(SESION)), /Ana/);
    assert.doesNotMatch(leer(csv.rutaDe(otra)), /Ana/);
  });

  test('si no puede escribir, avisa pero no revienta: la asistencia ya esta en la base', () => {
    const inservible = crearRegistroCsv({ carpeta: path.join(carpeta, 'archivo-no-carpeta') });
    fs.writeFileSync(path.join(carpeta, 'archivo-no-carpeta'), 'soy un archivo');

    let resultado;
    assert.doesNotThrow(() => {
      resultado = inservible.anexar(SESION, { matricula: '1', nombre: 'Ana', estado: 'present', hora: '08:00:00' });
    });
    assert.equal(resultado, false);
  });
});
