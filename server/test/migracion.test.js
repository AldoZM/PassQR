import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { migrar } from '../src/db.js';

/**
 * Las bases existentes tienen clases y asistencias reales del profesor.
 * CREATE TABLE IF NOT EXISTS no toca una tabla ya creada, asi que las columnas
 * nuevas solo llegan por ALTER TABLE, y solo si faltan.
 */

/** Una base con el esquema anterior a la cerca, con datos dentro. */
function baseVieja() {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'passqr-migracion-'));
  const db = new Database(path.join(carpeta, 'vieja.db'));
  db.exec(`
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY,
      subject TEXT NOT NULL,
      group_id TEXT NOT NULL,
      date TEXT NOT NULL,
      secret_key TEXT NOT NULL,
      is_active INTEGER DEFAULT 1,
      rotation_interval INTEGER DEFAULT 8,
      late_threshold_minutes INTEGER DEFAULT 15,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE attendances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      matricula TEXT NOT NULL,
      name TEXT NOT NULL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      status TEXT DEFAULT 'present',
      device_fingerprint TEXT,
      UNIQUE(session_id, matricula)
    );
    INSERT INTO sessions (id, subject, group_id, date, secret_key)
      VALUES ('SES-VIEJA', 'Calculo', 'Grupo 1', '2026-08-01', 'abc123');
    INSERT INTO attendances (session_id, matricula, name)
      VALUES ('SES-VIEJA', '315565401', 'Carlos Mendoza');
  `);
  return { db, carpeta };
}

function columnas(db, tabla) {
  return db.prepare(`PRAGMA table_info(${tabla})`).all().map((c) => c.name);
}

describe('Migracion de la base existente', () => {
  test('agrega las columnas nuevas sin tocar los datos', () => {
    const { db, carpeta } = baseVieja();

    migrar(db);

    assert.ok(columnas(db, 'sessions').includes('ip_referencia'));
    assert.ok(columnas(db, 'attendances').includes('ip_publica'));

    const sesion = db.prepare("SELECT * FROM sessions WHERE id = 'SES-VIEJA'").get();
    assert.equal(sesion.subject, 'Calculo');
    assert.equal(sesion.ip_referencia, null);

    const asistencia = db.prepare("SELECT * FROM attendances WHERE matricula = '315565401'").get();
    assert.equal(asistencia.name, 'Carlos Mendoza');

    db.close();
    fs.rmSync(carpeta, { recursive: true, force: true });
  });

  test('correrla dos veces no rompe nada', () => {
    const { db, carpeta } = baseVieja();

    migrar(db);
    migrar(db);

    assert.equal(columnas(db, 'sessions').filter((c) => c === 'ip_referencia').length, 1);
    assert.equal(db.prepare('SELECT COUNT(*) c FROM attendances').get().c, 1);

    db.close();
    fs.rmSync(carpeta, { recursive: true, force: true });
  });
});
