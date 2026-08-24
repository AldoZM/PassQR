import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { crearServidorDePrueba, sembrarSesion, sembrarAlumno } from './helpers/servidorDePrueba.js';

const PIN = '482913';

describe('La descarga del Excel entrega un archivo que Excel abre', () => {
  let servidor;

  before(async () => {
    process.env.TEACHER_PIN = PIN;
    servidor = await crearServidorDePrueba();
  });

  after(async () => {
    await servidor.cerrar();
    delete process.env.TEACHER_PIN;
  });

  beforeEach(() => {
    servidor.db.exec('DELETE FROM attendances; DELETE FROM sessions; DELETE FROM students;');
  });

  async function hojaDe(res, nombre) {
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(Buffer.from(await res.arrayBuffer()));
    return libro.getWorksheet(nombre);
  }

  test('el Excel de la clase trae al presente y al ausente, con su formato', async () => {
    const sesion = sembrarSesion(servidor.db, { grupo: 'Grupo 3' });
    sembrarAlumno(servidor.db, '111', 'Ana Ruiz', 'Grupo 3');
    sembrarAlumno(servidor.db, '222', 'Sofia Diaz', 'Grupo 3');
    servidor.db.prepare('INSERT INTO attendances (session_id, matricula, name, status) VALUES (?,?,?,?)')
      .run(sesion.id, '111', 'Ana Ruiz', 'present');

    const res = await servidor.pedir(`/api/sessions/${sesion.id}/export-excel?pin=${PIN}`);

    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-disposition'), /\.xlsx"$/);
    const hoja = await hojaDe(res, 'Asistencia');
    assert.equal(hoja.getRow(3).getCell(3).value, 'Ana Ruiz');
    assert.equal(hoja.getRow(3).getCell(5).value, 'PRESENTE');
    assert.equal(hoja.getRow(4).getCell(5).value, 'FALTA');
    assert.equal(hoja.getRow(2).getCell(1).font.bold, true);
  });

  test('el acumulado del semestre se descarga con el porcentaje como numero', async () => {
    const sesion = sembrarSesion(servidor.db, { grupo: 'Grupo 3' });
    sembrarAlumno(servidor.db, '111', 'Ana Ruiz', 'Grupo 3');
    servidor.db.prepare('INSERT INTO attendances (session_id, matricula, name, status) VALUES (?,?,?,?)')
      .run(sesion.id, '111', 'Ana Ruiz', 'present');

    const res = await servidor.pedir(`/api/reports/attendance/export-excel?group_id=Grupo%203&pin=${PIN}`);

    assert.equal(res.status, 200);
    const hoja = await hojaDe(res, 'Acumulado');
    assert.equal(hoja.getRow(3).getCell(2).value, 'Ana Ruiz');
    assert.equal(hoja.getRow(3).getCell(6).value, 100);
  });

  test('sin credencial no se descarga nada', async () => {
    const sesion = sembrarSesion(servidor.db);

    const res = await servidor.pedir(`/api/sessions/${sesion.id}/export-excel`);

    assert.equal(res.status, 401);
  });

  test('una clase que no existe da 404 y no un archivo roto', async () => {
    const res = await servidor.pedir(`/api/sessions/SES-NO-EXISTE/export-excel?pin=${PIN}`);

    assert.equal(res.status, 404);
  });
});
