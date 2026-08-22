import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { crearServidorDePrueba, sembrarSesion, sembrarAlumno } from './helpers/servidorDePrueba.js';

const PIN = '482913';

describe('Reporte acumulado del grupo', () => {
  let servidor;

  before(async () => {
    servidor = await crearServidorDePrueba();
  });

  after(async () => {
    await servidor.cerrar();
    delete process.env.TEACHER_PIN;
  });

  beforeEach(() => {
    servidor.db.exec('DELETE FROM attendances; DELETE FROM sessions; DELETE FROM students;');
    process.env.TEACHER_PIN = PIN;
  });

  const comoProfesor = (ruta, opciones = {}) =>
    servidor.pedir(ruta, { ...opciones, headers: { ...opciones.headers, 'x-teacher-pin': PIN } });

  const pedirReporte = async (grupo, query = '') =>
    (await comoProfesor(`/api/reports/attendance?group_id=${encodeURIComponent(grupo)}${query}`)).json();

  /** Registra a un alumno en una sesion con el estado dado. */
  function registrar(sesionId, matricula, nombre, status = 'present') {
    servidor.db.prepare(
      'INSERT INTO attendances (session_id, matricula, name, status) VALUES (?, ?, ?, ?)'
    ).run(sesionId, matricula, nombre, status);
  }

  /** Crea una sesion con una fecha concreta. */
  function sesionEnFecha(grupo, fecha) {
    const sesion = sembrarSesion(servidor.db, { grupo });
    servidor.db.prepare('UPDATE sessions SET date = ? WHERE id = ?').run(fecha, sesion.id);
    return sesion;
  }

  test('cuenta cuantas clases se han tomado en el grupo', async () => {
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza Hernandez');
    sembrarSesion(servidor.db);
    sembrarSesion(servidor.db);
    sembrarSesion(servidor.db);

    const reporte = await pedirReporte('Grupo 1');

    assert.equal(reporte.totalSesiones, 3);
    assert.equal(reporte.grupo, 'Grupo 1');
  });

  test('desglosa asistencias, retardos y faltas de cada alumno', async () => {
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza Hernandez');
    const uno = sembrarSesion(servidor.db);
    const dos = sembrarSesion(servidor.db);
    const tres = sembrarSesion(servidor.db);
    sembrarSesion(servidor.db);

    registrar(uno.id, '315565401', 'Carlos Mendoza Hernandez', 'present');
    registrar(dos.id, '315565401', 'Carlos Mendoza Hernandez', 'late');
    registrar(tres.id, '315565401', 'Carlos Mendoza Hernandez', 'manual');
    // En la cuarta no aparece: es falta.

    const reporte = await pedirReporte('Grupo 1');
    const carlos = reporte.alumnos.find((a) => a.matricula === '315565401');

    assert.equal(carlos.asistencias, 2, 'present y manual cuentan como asistencia');
    assert.equal(carlos.retardos, 1);
    assert.equal(carlos.faltas, 1);
  });

  test('el retardo suma al porcentaje pero se reporta aparte', async () => {
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza Hernandez');
    const uno = sembrarSesion(servidor.db);
    const dos = sembrarSesion(servidor.db);

    registrar(uno.id, '315565401', 'Carlos Mendoza Hernandez', 'present');
    registrar(dos.id, '315565401', 'Carlos Mendoza Hernandez', 'late');

    const reporte = await pedirReporte('Grupo 1');
    const carlos = reporte.alumnos.find((a) => a.matricula === '315565401');

    assert.equal(carlos.porcentaje, 100);
    assert.equal(carlos.retardos, 1);
  });

  test('pone primero a quien mas falta', async () => {
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza Hernandez');
    sembrarAlumno(servidor.db, '315565402', 'Valeria Gomez Sanchez');
    sembrarAlumno(servidor.db, '315565403', 'Mateo Rodriguez Silva');
    const uno = sembrarSesion(servidor.db);
    const dos = sembrarSesion(servidor.db);

    registrar(uno.id, '315565401', 'Carlos Mendoza Hernandez');
    registrar(dos.id, '315565401', 'Carlos Mendoza Hernandez');
    registrar(uno.id, '315565402', 'Valeria Gomez Sanchez');
    // Mateo no fue a ninguna.

    const reporte = await pedirReporte('Grupo 1');

    assert.deepEqual(
      reporte.alumnos.map((a) => a.matricula),
      ['315565403', '315565402', '315565401']
    );
  });

  test('no mezcla las clases de otro grupo', async () => {
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza Hernandez', 'Grupo 1');
    sembrarAlumno(servidor.db, '315565501', 'Ana Ruiz Palacios', 'Grupo 2');
    sembrarSesion(servidor.db, { grupo: 'Grupo 1' });
    sembrarSesion(servidor.db, { grupo: 'Grupo 2' });
    sembrarSesion(servidor.db, { grupo: 'Grupo 2' });

    const reporte = await pedirReporte('Grupo 1');

    assert.equal(reporte.totalSesiones, 1);
    assert.deepEqual(reporte.alumnos.map((a) => a.matricula), ['315565401']);
  });

  test('filtra por rango de fechas', async () => {
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza Hernandez');
    sesionEnFecha('Grupo 1', '2026-08-01');
    const deAgosto15 = sesionEnFecha('Grupo 1', '2026-08-15');
    sesionEnFecha('Grupo 1', '2026-09-01');

    registrar(deAgosto15.id, '315565401', 'Carlos Mendoza Hernandez');

    const reporte = await pedirReporte('Grupo 1', '&desde=2026-08-10&hasta=2026-08-20');

    assert.equal(reporte.totalSesiones, 1);
    assert.equal(reporte.alumnos[0].asistencias, 1);
    assert.equal(reporte.alumnos[0].porcentaje, 100);
  });

  test('un grupo sin clases no reporta porcentaje inventado', async () => {
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza Hernandez');

    const reporte = await pedirReporte('Grupo 1');

    assert.equal(reporte.totalSesiones, 0);
    assert.equal(reporte.alumnos[0].porcentaje, null);
    assert.equal(reporte.alumnos[0].faltas, 0);
  });

  test('redondea el porcentaje a un decimal', async () => {
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza Hernandez');
    const uno = sembrarSesion(servidor.db);
    sembrarSesion(servidor.db);
    sembrarSesion(servidor.db);

    registrar(uno.id, '315565401', 'Carlos Mendoza Hernandez');

    const reporte = await pedirReporte('Grupo 1');

    assert.equal(reporte.alumnos[0].porcentaje, 33.3);
  });

  test('exige el PIN del profesor', async () => {
    const res = await servidor.pedir('/api/reports/attendance?group_id=Grupo%201');

    assert.equal(res.status, 401);
  });

  test('exige que le digan el grupo', async () => {
    const res = await comoProfesor('/api/reports/attendance');

    assert.equal(res.status, 400);
  });

  test('lo exporta a Excel', async () => {
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza Hernandez');
    const uno = sembrarSesion(servidor.db);
    registrar(uno.id, '315565401', 'Carlos Mendoza Hernandez');

    const res = await comoProfesor('/api/reports/attendance/export-excel?group_id=Grupo%201');

    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /spreadsheet/);
    assert.match(res.headers.get('content-disposition'), /\.xlsx/);
  });
});
