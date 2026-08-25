import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { registro } from './registro.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ATTENDANCE_DB_PATH permite apuntar a otra base (pruebas, o un disco
// persistente en la nube) sin tocar la base local del profesor.
const dbPath = process.env.ATTENDANCE_DB_PATH
  ? path.resolve(process.env.ATTENDANCE_DB_PATH)
  : path.join(__dirname, '..', 'data', 'attendance.db');

const dataDir = path.dirname(dbPath);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(dbPath);

// Enable WAL mode for better concurrency performance
db.pragma('journal_mode = WAL');

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    matricula TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    email TEXT,
    group_id TEXT DEFAULT 'Grupo 1',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    subject TEXT NOT NULL,
    group_id TEXT NOT NULL,
    date TEXT NOT NULL,
    secret_key TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    rotation_interval INTEGER DEFAULT 8,
    late_threshold_minutes INTEGER DEFAULT 15,
    ip_referencia TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS attendances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    matricula TEXT NOT NULL,
    name TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    status TEXT DEFAULT 'present', -- 'present', 'late', 'manual'
    device_fingerprint TEXT,
    ip_publica TEXT,
    UNIQUE(session_id, matricula),
    FOREIGN KEY(session_id) REFERENCES sessions(id) ON DELETE CASCADE
  );
`);

/**
 * Lleva una base ya creada al esquema de hoy.
 *
 * CREATE TABLE IF NOT EXISTS no toca una tabla que ya existe, y la base del
 * profesor tiene clases y asistencias reales que no se pueden recrear. Es
 * idempotente: en una instalacion nueva no hace nada, porque las columnas ya
 * vienen en el CREATE TABLE.
 */
export function migrar(conexion) {
  const columnasDe = (tabla) =>
    conexion.prepare(`PRAGMA table_info(${tabla})`).all().map((c) => c.name);

  const agregar = (tabla, columna, tipo) => {
    if (!columnasDe(tabla).includes(columna)) {
      conexion.exec(`ALTER TABLE ${tabla} ADD COLUMN ${columna} ${tipo}`);
    }
  };

  agregar('sessions', 'ip_referencia', 'TEXT');
  agregar('attendances', 'ip_publica', 'TEXT');
}

migrar(db);

// Seed default students if empty
const count = db.prepare('SELECT COUNT(*) as count FROM students').get().count;
if (count === 0) {
  const seedStudents = [
    { matricula: '315565432', name: 'Aldo Zetina', group_id: 'Grupo 1' },
    { matricula: '315565401', name: 'Carlos Mendoza Hernández', group_id: 'Grupo 1' },
    { matricula: '315565402', name: 'Valeria Gómez Sánchez', group_id: 'Grupo 1' },
    { matricula: '315565403', name: 'Mateo Rodríguez Silva', group_id: 'Grupo 1' },
    { matricula: '315565404', name: 'Sofía Martínez Morales', group_id: 'Grupo 1' },
    { matricula: '315565405', name: 'Diego Fernando Torres', group_id: 'Grupo 1' },
    { matricula: '315565406', name: 'Camila Ortiz Vargas', group_id: 'Grupo 1' },
    { matricula: '315565407', name: 'Emiliano Castro Reyes', group_id: 'Grupo 1' },
    { matricula: '315565408', name: 'Lucía Navarro Romero', group_id: 'Grupo 1' },
    { matricula: '315565409', name: 'Santiago Flores Benítez', group_id: 'Grupo 1' }
  ];

  const insert = db.prepare('INSERT INTO students (matricula, name, group_id) VALUES (@matricula, @name, @group_id)');
  const insertMany = db.transaction((students) => {
    for (const student of students) insert.run(student);
  });
  insertMany(seedStudents);
  registro.info('📦 Base de datos inicializada con alumnos de ejemplo.');
}

export default db;
