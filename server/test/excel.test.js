import test, { describe, before } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { excelDeSesion, excelDeReporte } from '../src/excel.js';

const SESION = { id: 'SES-1', subject: 'Calculo', group_id: 'Grupo 3', date: '2026-08-23' };

const FILAS = [
  { numero: 1, matricula: '111', nombre: 'Ana Ruiz', grupo: 'Grupo 3', estado: 'PRESENTE', hora: '08:04:12', fecha: '2026-08-23' },
  { numero: 2, matricula: '222', nombre: 'Luis Mora', grupo: 'Grupo 3', estado: 'RETARDO', hora: '08:21:40', fecha: '2026-08-23' },
  { numero: 3, matricula: '333', nombre: 'Sofia Diaz', grupo: 'Grupo 3', estado: 'FALTA', hora: '-', fecha: '2026-08-23' }
];

/** Relee el buffer generado, que es lo unico que prueba de verdad el formato. */
async function abrir(buffer) {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(buffer);
  return libro;
}

describe('El Excel de la clase sale con formato, no en crudo', () => {
  let hoja;

  before(async () => {
    const libro = await abrir(await excelDeSesion({ sesion: SESION, filas: FILAS }));
    hoja = libro.getWorksheet('Asistencia');
  });

  test('la hoja se llama Asistencia y encabeza con la clase y la fecha', () => {
    assert.ok(hoja, 'debe existir la hoja Asistencia');
    assert.match(String(hoja.getCell('A1').value), /Calculo/);
    assert.match(String(hoja.getCell('A1').value), /Grupo 3/);
    assert.match(String(hoja.getCell('A1').value), /2026-08-23/);
  });

  test('los encabezados van en negrita sobre fondo de color', () => {
    const encabezado = hoja.getRow(2);

    assert.equal(encabezado.getCell(1).value, 'No.');
    assert.equal(encabezado.getCell(3).value, 'Nombre del Alumno');
    assert.equal(encabezado.getCell(1).font.bold, true);
    assert.equal(encabezado.getCell(1).fill.type, 'pattern');
  });

  test('cada alumno ocupa su renglon con todos sus datos', () => {
    const primera = hoja.getRow(3);

    assert.equal(primera.getCell(1).value, 1);
    assert.equal(String(primera.getCell(2).value), '111');
    assert.equal(primera.getCell(3).value, 'Ana Ruiz');
    assert.equal(primera.getCell(5).value, 'PRESENTE');
    assert.equal(primera.getCell(6).value, '08:04:12');
  });

  test('el estado se distingue por color, que es para lo que el profesor lo ojea', () => {
    const presente = hoja.getRow(3).getCell(5);
    const retardo = hoja.getRow(4).getCell(5);
    const falta = hoja.getRow(5).getCell(5);

    const colorDe = (celda) => celda.font?.color?.argb;
    assert.ok(colorDe(presente), 'PRESENTE debe llevar color');
    assert.notEqual(colorDe(presente), colorDe(retardo));
    assert.notEqual(colorDe(retardo), colorDe(falta));
    assert.notEqual(colorDe(presente), colorDe(falta));
  });

  test('ninguna columna se queda con el ancho por defecto, para que nada salga cortado', () => {
    const anchos = hoja.columns.map((c) => c.width);

    assert.equal(anchos.length, 7);
    assert.ok(anchos.every((a) => typeof a === 'number' && a > 0), `anchos: ${anchos}`);
  });

  test('los encabezados quedan congelados y con filtro', () => {
    assert.equal(hoja.views[0].state, 'frozen');
    assert.equal(hoja.views[0].ySplit, 2);
    assert.ok(hoja.autoFilter, 'debe traer autofiltro');
  });

  test('cierra con el conteo en una sola celda, que es lo que el profesor apunta en su lista', () => {
    const resumen = String(hoja.getRow(hoja.rowCount).getCell(1).value ?? '');

    assert.match(resumen, /Presentes: 1/);
    assert.match(resumen, /Retardos: 1/);
    assert.match(resumen, /Faltas: 1/);
    assert.match(resumen, /Total: 3/);
  });
});

describe('El Excel del acumulado del semestre tambien sale con formato', () => {
  let hoja;

  before(async () => {
    const reporte = {
      grupo: 'Grupo 3',
      totalSesiones: 10,
      desde: '2026-02-01',
      hasta: '2026-06-01',
      alumnos: [
        { matricula: '333', nombre: 'Sofia Diaz', asistencias: 3, retardos: 1, faltas: 6, porcentaje: 40 },
        { matricula: '111', nombre: 'Ana Ruiz', asistencias: 9, retardos: 1, faltas: 0, porcentaje: 100 }
      ]
    };
    const libro = await abrir(await excelDeReporte({ reporte }));
    hoja = libro.getWorksheet('Acumulado');
  });

  test('encabeza con el grupo y el periodo', () => {
    assert.match(String(hoja.getCell('A1').value), /Grupo 3/);
    assert.match(String(hoja.getCell('A1').value), /2026-02-01/);
  });

  test('resalta a quien esta en riesgo de perder el derecho a examen', () => {
    const enRiesgo = hoja.getRow(3);
    const alCorriente = hoja.getRow(4);

    assert.equal(enRiesgo.getCell(2).value, 'Sofia Diaz');
    assert.notEqual(enRiesgo.getCell(6).font?.color?.argb, alCorriente.getCell(6).font?.color?.argb);
  });

  test('el porcentaje se guarda como numero, para poder ordenar en Excel', () => {
    assert.equal(typeof hoja.getRow(3).getCell(6).value, 'number');
  });
});
