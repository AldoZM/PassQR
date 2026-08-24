import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { horaDeRegistro } from '../src/horas.js';

/**
 * SQLite guarda CURRENT_TIMESTAMP en UTC y sin marca de zona
 * ("2026-08-24 03:25:34"). new Date() de esa cadena la interpreta como hora
 * local, asi que el Excel mostraba una hora corrida: el CSV decia 21:25 y el
 * Excel 03:25 a.m. del dia siguiente para el mismo alumno.
 */
describe('La hora que ve el profesor es la hora del salon', () => {
  test('convierte el UTC de SQLite a la hora local del profesor', () => {
    assert.equal(horaDeRegistro('2026-08-24 03:25:34', 'America/Mexico_City'), '21:25:34');
  });

  test('respeta la zona que se le pida', () => {
    assert.equal(horaDeRegistro('2026-08-24 03:25:34', 'UTC'), '03:25:34');
    assert.equal(horaDeRegistro('2026-08-24 03:25:34', 'Europe/Madrid'), '05:25:34');
  });

  test('usa reloj de 24 horas, igual que el CSV', () => {
    assert.equal(horaDeRegistro('2026-08-24 20:00:00', 'UTC'), '20:00:00');
    assert.doesNotMatch(horaDeRegistro('2026-08-24 20:00:00', 'UTC'), /m\./);
  });

  test('acepta tambien un ISO con Z, por si la fila viene de otro lado', () => {
    assert.equal(horaDeRegistro('2026-08-24T03:25:34Z', 'UTC'), '03:25:34');
  });

  test('sin registro devuelve un guion, no "Invalid Date"', () => {
    assert.equal(horaDeRegistro(null, 'UTC'), '-');
    assert.equal(horaDeRegistro('', 'UTC'), '-');
    assert.equal(horaDeRegistro('no es una fecha', 'UTC'), '-');
  });
});
