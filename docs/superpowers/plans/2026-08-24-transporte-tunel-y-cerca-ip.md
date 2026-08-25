# Transporte por túnel y cerca por IP pública — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el teléfono de un alumno alcance el servidor del profesor a través de un túnel público, y que solo se registre quien salga por la misma red que el profesor.

**Architecture:** El servidor no cambia de forma: sigue siendo un proceso en `localhost:3001`. `scripts/arrancar.js` levanta `cloudflared` al lado y le pasa la URL pública al servidor por la variable de entorno `URL_PUBLICA`; el QR lleva esa URL. Cada sesión guarda la IP pública del profesor, y `POST /attendances/scan` rechaza a quien no venga de ella. La LAN queda como respaldo cuando no hay túnel.

**Tech Stack:** Node 20+ (ESM), Express, Socket.IO, better-sqlite3, `node:test`, React 19 + Vite 6 + Tailwind 4, `cloudflared` (npm).

**Spec:** `docs/superpowers/specs/2026-08-24-transporte-tunel-y-cerca-ip-design.md`

## Global Constraints

- **Nunca correr las pruebas sin `ATTENDANCE_DB_PATH`.** Dentro de `server/`: `ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test`. El helper `test/helpers/servidorDePrueba.js` ya lo pone solo, pero cualquier prueba que importe `db.js` fuera del helper debe ponerlo antes.
- **Nunca `git add -A`.** El repositorio es público y el proyecto genera `server/data/attendance.db`, `server/data/credencial.json` y `registros/*.csv` con nombres y matrículas reales. Añadir archivos por ruta explícita, siempre.
- **Nunca `console.log` en código que corra bajo pruebas.** `node --test` usa el stdout del proceso hijo como canal de protocolo. Usar `server/src/registro.js`, que se calla al detectar `NODE_TEST_CONTEXT`.
- **Los commits no se firman como IA.** Ni `Co-Authored-By`, ni menciones a Claude o Anthropic. Mensajes en español, sin acentos en el asunto (el resto del repositorio es así).
- **Un solo lugar decide cada cosa.** `autenticacion.js` decide quién es el profesor; `redLocal.js`, cuál es la IP de la LAN; `ipPublica.js` y `tunel.js` serán los nuevos únicos dueños de su decisión. Si una regla aparece en dos archivos, es un bug esperando.
- **Windows, macOS y Linux.** Nada que dependa de un binario instalado a mano ni de rutas con separador fijo.
- **Versión exacta de la dependencia nueva:** `cloudflared` `^0.7.3` en el `package.json` de la raíz.
- Toda ruta de archivo en este plan es relativa a la raíz del repositorio, `PassQR/`.

---

### Task 1: Cerrar el trabajo de macOS que ya está en el árbol

Antes de construir encima hay que dejar la rama limpia. `redLocal.js`, `consejoDeInstalacion.js`, `iniciar.command`, `.gitattributes` y el bump de `better-sqlite3` ya están escritos y probados, pero sin confirmar y sin ADR. El plan entero depende de `redLocal.js`, así que esto va primero.

**Files:**
- Modify: `BITACORA.md` (añadir ADR-24 y ADR-25 al final)
- Commit (ya existentes, sin cambios): `server/src/redLocal.js`, `server/src/consejoDeInstalacion.js`, `server/test/redLocal.test.js`, `server/test/consejoDeInstalacion.test.js`, `scripts/arrancar.js`, `server/src/routes/api.js`, `server/package.json`, `server/package-lock.json`, `package-lock.json`, `iniciar.command`, `.gitattributes`

**Interfaces:**
- Consumes: nada.
- Produces: `elegirIpDeLaRed(interfaces?) -> string` y `ipsCandidatas(interfaces?) -> Array<{name, ip, isLan}>` de `server/src/redLocal.js`; `consejoDeInstalacion(plataforma?) -> string` de `server/src/consejoDeInstalacion.js`. Ambos ya escritos.

- [ ] **Step 1: Verificar que el árbol está como se espera**

```bash
git status -s
```

Esperado: `.gitattributes` e `iniciar.command` en el índice; `scripts/arrancar.js`, `server/src/routes/api.js`, `server/package.json` y los `package-lock.json` modificados; `server/src/redLocal.js`, `server/src/consejoDeInstalacion.js` y sus dos pruebas sin seguimiento. **Ningún archivo de `server/data/` ni de `registros/`.** Si aparece alguno, detenerse: no está en `.gitignore` y no debe subir.

- [ ] **Step 2: Correr las pruebas**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test
```

Esperado: `pass 156`, `fail 0`.

- [ ] **Step 3: Escribir los dos ADRs**

Al final de `BITACORA.md`, después del ADR-23:

```markdown
* **ADR-24:** **La IP de la LAN se decide en un solo lugar:** esa IP viaja dentro del QR, y estaba escrita dos veces — en `scripts/arrancar.js` y en `routes/api.js` — con reglas distintas y con `192.168.100.4` como respaldo en duro. Si se elegia la de un adaptador virtual, el telefono del alumno abria una direccion que no existe y se quedaba cargando sin dar error. Ahora vive en `src/redLocal.js`, que ademas recibe la tabla de interfaces como parametro: asi se prueba el comportamiento de macOS desde Windows y al contrario, que era justo lo que no se podia verificar. Sin candidatas devuelve `localhost`, no una IP inventada. Es la misma leccion del ADR-23.
* **ADR-25:** **macOS y fallo de instalacion legible:** `iniciar.command` da el doble clic en Mac que `iniciar.bat` da en Windows, y `.gitattributes` lo marca `eol=lf` porque con saltos de linea de Windows macOS lo rechaza. `better-sqlite3` sube a `^12.11.1`, que es la primera con binarios para Node 22 y 24. Cuando aun asi falla la instalacion, el error es un muro de node-gyp ilegible para quien solo queria pasar lista: `src/consejoDeInstalacion.js` lo traduce a dos caminos concretos segun la plataforma, y `arrancar.js` aborta ahi en vez de seguir hacia un error peor mas adelante.
```

- [ ] **Step 4: Confirmar, por ruta explícita**

```bash
git add .gitattributes iniciar.command scripts/arrancar.js server/src/routes/api.js \
        server/src/redLocal.js server/src/consejoDeInstalacion.js \
        server/test/redLocal.test.js server/test/consejoDeInstalacion.test.js \
        server/package.json server/package-lock.json package-lock.json BITACORA.md
git status -s
```

Verificar que lo que quedó en el índice es exactamente eso y nada más. Luego:

```bash
git commit -m "Un solo lugar decide la IP de la LAN, y el sistema corre en Mac

La IP que va dentro del QR estaba escrita dos veces con reglas distintas y
una direccion de respaldo en duro. Ahora vive en redLocal.js, que recibe la
tabla de interfaces para poder probar macOS desde Windows.

Ademas: iniciar.command para el doble clic en Mac, better-sqlite3 al 12 por
los binarios de Node 22 y 24, y un consejo legible cuando la instalacion se
cae por node-gyp."
```

---

### Task 2: `ipPublica.js` — de dónde viene una petición

El módulo con más filo del plan. Si esto se implementa mal, la cerca es decorativa.

**Files:**
- Create: `server/src/ipPublica.js`
- Test: `server/test/ipPublica.test.js`

**Interfaces:**
- Consumes: nada.
- Produces:
  - `ipDeLaPeticion(req) -> string | null` — recibe un objeto con `headers` y `socket.remoteAddress`.
  - `mismaRed(a, b) -> boolean`
  - `normalizar(direccion) -> string | null`

- [ ] **Step 1: Escribir las pruebas que fallan**

Crear `server/test/ipPublica.test.js`:

```javascript
import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { ipDeLaPeticion, mismaRed, normalizar } from '../src/ipPublica.js';

/**
 * De donde viene una peticion decide si un alumno pasa lista o no. El unico
 * encabezado en el que se puede confiar es CF-Connecting-IP, y solo cuando la
 * conexion entro por loopback: el tunel corre en esta misma maquina. Desde
 * cualquier otro origen el encabezado lo escribio quien quiso.
 */

function peticion({ desde, headers = {} }) {
  return { headers, socket: { remoteAddress: desde } };
}

describe('De donde viene una peticion', () => {
  test('confia en CF-Connecting-IP cuando la conexion entra por loopback', () => {
    const req = peticion({
      desde: '127.0.0.1',
      headers: { 'cf-connecting-ip': '132.248.10.5' }
    });
    assert.equal(ipDeLaPeticion(req), '132.248.10.5');
  });

  test('confia en CF-Connecting-IP cuando loopback llega como ::1', () => {
    const req = peticion({ desde: '::1', headers: { 'cf-connecting-ip': '132.248.10.5' } });
    assert.equal(ipDeLaPeticion(req), '132.248.10.5');
  });

  test('IGNORA CF-Connecting-IP cuando la conexion no viene de loopback', () => {
    const req = peticion({
      desde: '10.104.131.99',
      headers: { 'cf-connecting-ip': '132.248.10.5' }
    });
    assert.equal(ipDeLaPeticion(req), '10.104.131.99');
  });

  test('nunca usa X-Forwarded-For, ni siquiera desde loopback', () => {
    const req = peticion({
      desde: '127.0.0.1',
      headers: { 'x-forwarded-for': '132.248.10.5' }
    });
    assert.equal(ipDeLaPeticion(req), '127.0.0.1');
  });

  test('sin socket ni encabezados devuelve null en vez de reventar', () => {
    assert.equal(ipDeLaPeticion({}), null);
    assert.equal(ipDeLaPeticion({ headers: {}, socket: {} }), null);
  });
});

describe('Normalizacion de direcciones', () => {
  test('una IPv4 mapeada a IPv6 se compara como IPv4', () => {
    assert.equal(normalizar('::ffff:10.0.0.1'), '10.0.0.1');
    assert.ok(mismaRed('::ffff:10.0.0.1', '10.0.0.1'));
  });

  test('dos IPv4 distintas no son la misma red', () => {
    assert.equal(mismaRed('132.248.10.5', '189.203.44.7'), false);
  });

  test('dos IPv6 del mismo /64 son la misma red', () => {
    assert.ok(mismaRed('2806:2f0:5000:abcd:1::9', '2806:2f0:5000:abcd:ffff::1'));
  });

  test('dos IPv6 de /64 distinto no son la misma red', () => {
    assert.equal(mismaRed('2806:2f0:5000:abcd::1', '2806:2f0:5000:ef01::1'), false);
  });

  test('comparar contra null o vacio es siempre falso', () => {
    assert.equal(mismaRed(null, '10.0.0.1'), false);
    assert.equal(mismaRed('10.0.0.1', null), false);
    assert.equal(mismaRed('', ''), false);
  });
});
```

- [ ] **Step 2: Correr las pruebas para ver que fallan**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test test/ipPublica.test.js
```

Esperado: FAIL, `Cannot find module '../src/ipPublica.js'`.

- [ ] **Step 3: Escribir el módulo**

Crear `server/src/ipPublica.js`:

```javascript
/**
 * El unico lugar que decide de donde viene una peticion.
 *
 * Esa decision es la cerca del ADR-27: si esta mal, un alumno ausente pasa
 * lista desde su casa. El unico encabezado confiable es CF-Connecting-IP, que
 * pone Cloudflare, y solo cuando la conexion entro por loopback, porque el
 * tunel corre en esta misma maquina y se conecta a localhost. Desde cualquier
 * otro origen ese encabezado lo escribio quien quiso.
 *
 * X-Forwarded-For no se usa nunca: es el mas facil de falsificar y no aporta
 * nada que CF-Connecting-IP no de.
 */

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** Quita el envoltorio IPv6 de una IPv4 y recorta espacios. */
export function normalizar(direccion) {
  if (typeof direccion !== 'string') return null;
  const limpia = direccion.trim();
  if (!limpia) return null;
  const mapeada = limpia.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  return mapeada ? mapeada[1] : limpia;
}

function esLoopback(direccion) {
  return LOOPBACK.has(direccion);
}

export function ipDeLaPeticion(req) {
  const origen = req?.socket?.remoteAddress;
  const directa = normalizar(origen);

  if (directa && esLoopback(origen) && req?.headers) {
    const delTunel = normalizar(req.headers['cf-connecting-ip']);
    if (delTunel) return delTunel;
  }

  return directa;
}

/** Prefijo /64 de una IPv6: los cuatro primeros grupos, ya expandidos. */
function prefijo64(direccion) {
  const partes = direccion.toLowerCase().split('::');
  const izquierda = partes[0] ? partes[0].split(':') : [];
  if (partes.length === 1) return izquierda.slice(0, 4).join(':');

  const derecha = partes[1] ? partes[1].split(':') : [];
  const faltantes = 8 - izquierda.length - derecha.length;
  const completa = [...izquierda, ...Array(faltantes).fill('0'), ...derecha];
  return completa.slice(0, 4).map((g) => String(parseInt(g || '0', 16))).join(':');
}

export function mismaRed(a, b) {
  const uno = normalizar(a);
  const dos = normalizar(b);
  if (!uno || !dos) return false;

  const unoEsV6 = uno.includes(':');
  const dosEsV6 = dos.includes(':');
  if (unoEsV6 !== dosEsV6) return false;

  // Cada dispositivo del campus tiene su propia IPv6; comparandolas enteras la
  // cerca rechazaria a todos. El /64 es la red, que es lo que se comparte.
  if (unoEsV6) return prefijo64(uno) === prefijo64(dos);

  return uno === dos;
}
```

- [ ] **Step 4: Correr las pruebas**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test test/ipPublica.test.js
```

Esperado: PASS, 11 pruebas.

- [ ] **Step 5: Commit**

```bash
git add server/src/ipPublica.js server/test/ipPublica.test.js
git commit -m "Decide de donde viene una peticion en un solo lugar

CF-Connecting-IP solo se respeta cuando la conexion entra por loopback,
porque el tunel corre en esta misma maquina. Desde cualquier otro origen ese
encabezado lo escribio quien quiso. X-Forwarded-For no se usa nunca.

Las IPv6 se comparan por prefijo /64: cada dispositivo del campus tiene la
suya, y comparandolas enteras la cerca rechazaria a todos."
```

---

### Task 3: Descubrir la IP pública del salón

Separado de la Task 2 porque hace red y la anterior es pura.

**Files:**
- Modify: `server/src/ipPublica.js` (añadir al final)
- Modify: `server/test/ipPublica.test.js` (añadir un `describe` al final)

**Interfaces:**
- Consumes: nada de tareas anteriores.
- Produces: `descubrirIpPublica({ fetchImpl?, timeoutMs? }) -> Promise<string | null>` — devuelve `null` en cualquier fallo, nunca lanza.

- [ ] **Step 1: Escribir las pruebas que fallan**

Añadir al final de `server/test/ipPublica.test.js`:

```javascript
import { descubrirIpPublica } from '../src/ipPublica.js';

/**
 * De aqui sale la referencia contra la que se compara a cada alumno. El caso
 * que mas caro sale es el del fallo: si esto devolviera algo inventado en vez
 * de null, la cerca rechazaria al grupo entero.
 */
describe('La IP publica del salon', () => {
  test('devuelve la direccion que responde el servicio', async () => {
    const fetchImpl = async () => ({ ok: true, text: async () => '132.248.10.5\n' });
    assert.equal(await descubrirIpPublica({ fetchImpl }), '132.248.10.5');
  });

  test('devuelve null si el servicio contesta con error', async () => {
    const fetchImpl = async () => ({ ok: false, text: async () => '' });
    assert.equal(await descubrirIpPublica({ fetchImpl }), null);
  });

  test('devuelve null si la peticion revienta, sin propagar el error', async () => {
    const fetchImpl = async () => { throw new Error('sin red'); };
    assert.equal(await descubrirIpPublica({ fetchImpl }), null);
  });

  test('devuelve null si la respuesta no parece una IP', async () => {
    const fetchImpl = async () => ({ ok: true, text: async () => '<html>error</html>' });
    assert.equal(await descubrirIpPublica({ fetchImpl }), null);
  });
});
```

- [ ] **Step 2: Correr las pruebas para ver que fallan**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test test/ipPublica.test.js
```

Esperado: FAIL, `descubrirIpPublica is not a function`.

- [ ] **Step 3: Implementar**

Añadir al final de `server/src/ipPublica.js`:

```javascript
const SERVICIO_IP = 'https://api.ipify.org';

/**
 * La IP publica por la que sale esta maquina: la referencia de la cerca.
 *
 * No se puede sacar de la peticion del profesor, porque el abre el panel en
 * localhost y por ahi el servidor solo ve 127.0.0.1.
 *
 * Ante cualquier fallo devuelve null, y quien llama debe entenderlo como
 * "sesion sin cerca". Nunca lanza: una cerca que no sabe contra que comparar
 * no puede rechazar a nadie, y bloquear al grupo entero por un problema de
 * red seria el peor resultado posible.
 */
export async function descubrirIpPublica({ fetchImpl = fetch, timeoutMs = 5000 } = {}) {
  try {
    const respuesta = await fetchImpl(SERVICIO_IP, { signal: AbortSignal.timeout(timeoutMs) });
    if (!respuesta?.ok) return null;

    const texto = (await respuesta.text())?.trim();
    const direccion = normalizar(texto);
    if (!direccion) return null;

    const pareceIp = /^\d+\.\d+\.\d+\.\d+$/.test(direccion) || direccion.includes(':');
    return pareceIp ? direccion : null;
  } catch {
    return null;
  }
}
```

- [ ] **Step 4: Correr las pruebas**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test test/ipPublica.test.js
```

Esperado: PASS, 15 pruebas.

- [ ] **Step 5: Commit**

```bash
git add server/src/ipPublica.js server/test/ipPublica.test.js
git commit -m "Averigua la IP publica del salon, y si falla no cerca a nadie

No se puede sacar de la peticion del profesor: el abre el panel en localhost
y por ahi el servidor solo ve 127.0.0.1. Sale de una consulta a un servicio
externo, con el fetch inyectable para poder probarla.

Ante cualquier fallo devuelve null, que quien llama entiende como sesion sin
cerca. Bloquear al grupo entero por un problema de red seria peor que no
cercar."
```

---

### Task 4: Migración de la base

**Files:**
- Modify: `server/src/db.js` (el bloque `CREATE TABLE` y añadir la migración justo después)
- Test: `server/test/migracion.test.js`

**Interfaces:**
- Consumes: nada.
- Produces: `sessions.ip_referencia TEXT` y `attendances.ip_publica TEXT` en toda base, nueva o existente. Exporta `migrar(db) -> void` desde `server/src/db.js` para poder probarla contra una base construida a mano.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `server/test/migracion.test.js`:

```javascript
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
```

- [ ] **Step 2: Correr la prueba para ver que falla**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test test/migracion.test.js
```

Esperado: FAIL, `migrar is not a function`.

- [ ] **Step 3: Implementar**

En `server/src/db.js`, dentro del `db.exec(...)` que crea las tablas, añadir la columna a cada tabla para que las instalaciones nuevas ya nazcan con ella:

- En `CREATE TABLE IF NOT EXISTS sessions`, después de `late_threshold_minutes INTEGER DEFAULT 15,`: añadir `ip_referencia TEXT,`
- En `CREATE TABLE IF NOT EXISTS attendances`, después de `device_fingerprint TEXT,`: añadir `ip_publica TEXT,`

Después del bloque `db.exec(...)`, añadir:

```javascript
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
```

La llamada `migrar(db)` debe quedar **antes** del bloque que siembra alumnos por defecto (`const count = db.prepare('SELECT COUNT(*) ...`).

- [ ] **Step 4: Correr las pruebas**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test test/migracion.test.js
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test
```

Esperado: la primera, PASS con 2 pruebas. La segunda, `fail 0` — la migración no rompe ninguna prueba existente.

- [ ] **Step 5: Commit**

```bash
git add server/src/db.js server/test/migracion.test.js
git commit -m "Migra la base existente a las columnas de la cerca

CREATE TABLE IF NOT EXISTS no toca una tabla ya creada, y la base del
profesor lleva clases y asistencias reales. Las columnas nuevas llegan por
ALTER TABLE y solo si faltan, asi que correr la migracion dos veces no hace
nada la segunda."
```

---

### Task 5: La sesión guarda su IP de referencia

**Files:**
- Modify: `server/src/routes/api.js` (importaciones, `sinLlave`, `POST /sessions`)
- Test: `server/test/cercaIp.test.js`

**Interfaces:**
- Consumes: `descubrirIpPublica` de `server/src/ipPublica.js`.
- Produces: `POST /api/sessions` guarda `ip_referencia`; la respuesta nunca la incluye. `createApiRouter(io, { descubrirIp })` acepta un segundo argumento opcional para inyectar el descubrimiento en pruebas; por defecto usa `descubrirIpPublica`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crear `server/test/cercaIp.test.js`:

```javascript
import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { crearServidorDePrueba } from './helpers/servidorDePrueba.js';

const PIN = '482913';

describe('La sesion guarda la IP publica del salon', () => {
  let servidor;

  before(async () => {
    // Mismo camino que networkInfo.test.js: la credencial sale del entorno.
    process.env.TEACHER_PIN = PIN;
    servidor = await crearServidorDePrueba({ ipPublica: '132.248.10.5' });
  });

  after(async () => {
    await servidor.cerrar();
    delete process.env.TEACHER_PIN;
  });

  beforeEach(() => {
    servidor.db.exec('DELETE FROM attendances; DELETE FROM sessions;');
  });

  function crearSesion() {
    return servidor.pedir('/api/sessions', {
      method: 'POST',
      headers: { 'x-teacher-pin': PIN },
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });
  }

  test('la guarda al crear la clase', async () => {
    const respuesta = await crearSesion();
    assert.equal(respuesta.status, 201);

    const { id } = await respuesta.json();
    const fila = servidor.db.prepare('SELECT ip_referencia FROM sessions WHERE id = ?').get(id);
    assert.equal(fila.ip_referencia, '132.248.10.5');
  });

  test('nunca sale en la respuesta, igual que la llave HMAC', async () => {
    const cuerpo = await (await crearSesion()).json();
    assert.equal(cuerpo.ip_referencia, undefined);
    assert.equal(cuerpo.secret_key, undefined);
  });
});

describe('Sin IP publica no hay cerca', () => {
  let servidor;

  before(async () => {
    process.env.TEACHER_PIN = PIN;
    servidor = await crearServidorDePrueba({ ipPublica: null });
  });

  after(async () => {
    await servidor.cerrar();
    delete process.env.TEACHER_PIN;
  });

  test('la sesion queda con ip_referencia en null', async () => {
    const respuesta = await servidor.pedir('/api/sessions', {
      method: 'POST',
      headers: { 'x-teacher-pin': PIN },
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });

    const { id } = await respuesta.json();
    const fila = servidor.db.prepare('SELECT ip_referencia FROM sessions WHERE id = ?').get(id);
    assert.equal(fila.ip_referencia, null);
  });
});
```

- [ ] **Step 2: Extender el helper de pruebas**

En `server/test/helpers/servidorDePrueba.js`, cambiar la firma y el montaje del router:

```javascript
export async function crearServidorDePrueba({ ipPublica = null } = {}) {
```

y donde hoy dice `app.use('/api', createApiRouter(io));`, poner:

```javascript
  app.use('/api', createApiRouter(io, { descubrirIp: async () => ipPublica }));
```

Los llamados existentes sin argumentos siguen funcionando: `ipPublica` queda en `null`, o sea sesiones sin cerca, que es el comportamiento de hoy.

- [ ] **Step 3: Correr las pruebas para ver que fallan**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test test/cercaIp.test.js
```

Esperado: FAIL — `ip_referencia` sale `undefined` porque nadie la escribe.

- [ ] **Step 4: Implementar**

En `server/src/routes/api.js`:

1. Añadir a las importaciones:

```javascript
import { ipDeLaPeticion, mismaRed, descubrirIpPublica } from '../ipPublica.js';
```

2. Cambiar la firma del router:

```javascript
export function createApiRouter(io, { descubrirIp = descubrirIpPublica } = {}) {
```

3. En `sinLlave`, quitar también la IP de referencia:

```javascript
function sinLlave(sesion) {
  if (!sesion) return sesion;
  // La llave HMAC es lo unico que impide falsificar el QR. La IP de referencia
  // no es un secreto, pero es de la red del profesor y el alumno no la necesita.
  const { secret_key, ip_referencia, ...publica } = sesion;
  return publica;
}
```

4. En `POST /sessions`, volver el manejador `async` y guardar la IP:

```javascript
  router.post('/sessions', exigirProfesor, async (req, res) => {
    try {
      const { subject, group_id, rotation_interval = 8, late_threshold_minutes = 15 } = req.body;
      if (!subject || !group_id) {
        return res.status(400).json({ error: 'Materia y grupo son obligatorios.' });
      }

      const id = 'SES-' + crypto.randomBytes(4).toString('hex').toUpperCase();
      const secret_key = crypto.randomBytes(16).toString('hex');
      const date = new Date().toISOString().split('T')[0];

      // La cerca del ADR-27. Si no se puede averiguar, la sesion queda sin
      // cerca antes que rechazar a un grupo entero por un problema de red.
      const ipReferencia = await descubrirIp();

      const stmt = db.prepare(`
        INSERT INTO sessions (id, subject, group_id, date, secret_key, is_active, rotation_interval, late_threshold_minutes, ip_referencia)
        VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)
      `);
      stmt.run(id, subject, group_id, date, secret_key, Number(rotation_interval), Number(late_threshold_minutes), ipReferencia);

      const newSession = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
      res.status(201).json({ ...sinLlave(newSession), cercaActiva: Boolean(ipReferencia) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
```

- [ ] **Step 5: Correr las pruebas**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test test/cercaIp.test.js
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test
```

Esperado: la primera, PASS con 3 pruebas. La segunda, `fail 0`.

- [ ] **Step 6: Commit**

```bash
git add server/src/routes/api.js server/test/helpers/servidorDePrueba.js server/test/cercaIp.test.js
git commit -m "Cada clase guarda la IP publica desde la que se dio

Es la referencia contra la que se comparara a cada alumno. Sale del
descubrimiento, no de la peticion del profesor, que llega por localhost.

Si el descubrimiento falla la sesion queda sin cerca y se dice en la
respuesta, en vez de rechazar a un grupo entero por un problema de red. La IP
se filtra en sinLlave junto a la llave HMAC."
```

---

### Task 6: La cerca rechaza al que no viene de la red del salón

**Files:**
- Modify: `server/src/routes/api.js` (`POST /attendances/scan`)
- Modify: `server/test/cercaIp.test.js` (añadir un `describe`)

**Interfaces:**
- Consumes: `ipDeLaPeticion`, `mismaRed` de `server/src/ipPublica.js`; el helper `crearServidorDePrueba({ ipPublica })` de la Task 5.
- Produces: `POST /api/attendances/scan` responde `403 { error, fueraDeRed: true }` y emite `fuera_de_red` con `{ sessionId, matricula, ipAlumno, timestamp }` a la sala `session:<id>`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Añadir al final de `server/test/cercaIp.test.js`:

```javascript
import { sembrarSesion, sembrarAlumno } from './helpers/servidorDePrueba.js';
import { generateSessionToken } from '../src/tokenManager.js';

/**
 * El servidor de prueba escucha en 127.0.0.1, o sea que toda peticion entra
 * por loopback y CF-Connecting-IP se respeta. Eso permite simular desde donde
 * llega cada alumno.
 */
describe('La cerca por IP publica', () => {
  let servidor;

  before(async () => {
    servidor = await crearServidorDePrueba({ ipPublica: '132.248.10.5' });
  });

  after(async () => {
    await servidor.cerrar();
  });

  beforeEach(() => {
    servidor.db.exec('DELETE FROM attendances; DELETE FROM sessions;');
    servidor.emitidos.length = 0;
  });

  function sesionCercada(ipReferencia = '132.248.10.5') {
    const sesion = sembrarSesion(servidor.db);
    servidor.db.prepare('UPDATE sessions SET ip_referencia = ? WHERE id = ?')
      .run(ipReferencia, sesion.id);
    return sesion;
  }

  function escanearDesde(sesion, matricula, ip, huella = 'telefono-' + matricula) {
    const { token } = generateSessionToken(sesion.id, sesion.secreto, sesion.intervalo);
    return servidor.pedir('/api/attendances/scan', {
      method: 'POST',
      headers: { 'cf-connecting-ip': ip },
      body: JSON.stringify({ token, matricula, device_fingerprint: huella })
    });
  }

  test('acepta al alumno que sale por la misma IP que el profesor', async () => {
    const sesion = sesionCercada();
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza');

    const respuesta = await escanearDesde(sesion, '315565401', '132.248.10.5');
    assert.equal(respuesta.status, 201);
  });

  test('rechaza al que sale por otra IP y avisa al panel', async () => {
    const sesion = sesionCercada();
    sembrarAlumno(servidor.db, '315565402', 'Valeria Gomez');

    const respuesta = await escanearDesde(sesion, '315565402', '189.203.44.7');
    assert.equal(respuesta.status, 403);

    const cuerpo = await respuesta.json();
    assert.equal(cuerpo.fueraDeRed, true);

    const aviso = servidor.emitidos.find((e) => e.evento === 'fuera_de_red');
    assert.ok(aviso, 'el panel debe enterarse del rechazo');
    assert.equal(aviso.sala, `session:${sesion.id}`);
    assert.equal(aviso.payload.matricula, '315565402');
  });

  test('el rechazo no deja asistencia en la base', async () => {
    const sesion = sesionCercada();
    await escanearDesde(sesion, '315565402', '189.203.44.7');

    const cuenta = servidor.db
      .prepare('SELECT COUNT(*) c FROM attendances WHERE session_id = ?')
      .get(sesion.id).c;
    assert.equal(cuenta, 0);
  });

  test('el rechazo no consume la regla de un dispositivo por matricula', async () => {
    const sesion = sesionCercada();
    sembrarAlumno(servidor.db, '315565403', 'Mateo Rodriguez');

    // Mismo telefono: primero rechazado por la cerca, luego ya en la red buena.
    await escanearDesde(sesion, '315565403', '189.203.44.7', 'telefono-de-mateo');
    const segunda = await escanearDesde(sesion, '315565403', '132.248.10.5', 'telefono-de-mateo');

    assert.equal(segunda.status, 201);
  });

  test('con la sesion sin cerca pasa cualquiera', async () => {
    const sesion = sembrarSesion(servidor.db); // ip_referencia queda en NULL
    sembrarAlumno(servidor.db, '315565404', 'Sofia Martinez');

    const respuesta = await escanearDesde(sesion, '315565404', '189.203.44.7');
    assert.equal(respuesta.status, 201);
  });

  test('guarda la IP de cada registro aceptado', async () => {
    const sesion = sesionCercada();
    sembrarAlumno(servidor.db, '315565405', 'Diego Ruiz');

    await escanearDesde(sesion, '315565405', '132.248.10.5');

    const fila = servidor.db
      .prepare('SELECT ip_publica FROM attendances WHERE matricula = ?')
      .get('315565405');
    assert.equal(fila.ip_publica, '132.248.10.5');
  });
});
```

- [ ] **Step 2: Correr las pruebas para ver que fallan**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test test/cercaIp.test.js
```

Esperado: FAIL — el rechazo devuelve `201` en vez de `403`.

- [ ] **Step 3: Implementar**

En `server/src/routes/api.js`, dentro de `router.post('/attendances/scan', ...)`, **después** del bloque que valida el token (`if (!isValid) { ... }`) y **antes** del bloque que busca `existing`:

```javascript
      // La cerca del ADR-27: solo se registra quien sale por la misma red que
      // el profesor. Si la sesion no tiene referencia, no hay cerca y pasa
      // cualquiera: preferimos un colado a rechazar al grupo entero.
      const ipAlumno = ipDeLaPeticion(req);
      if (session.ip_referencia && !mismaRed(ipAlumno, session.ip_referencia)) {
        io.to(`session:${session.id}`).emit('fuera_de_red', {
          sessionId: session.id,
          matricula: cleanMatricula,
          ipAlumno,
          timestamp: new Date().toISOString()
        });

        return res.status(403).json({
          error: 'Estas fuera de la red del salon. Si estas en clase, pidele al profesor que te registre a mano.',
          fueraDeRed: true
        });
      }
```

Y en el `INSERT INTO attendances`, añadir la columna:

```javascript
      const insertStmt = db.prepare(`
        INSERT INTO attendances (session_id, matricula, name, status, device_fingerprint, ip_publica)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const info = insertStmt.run(session.id, cleanMatricula, studentName, status, device_fingerprint || null, ipAlumno);
```

- [ ] **Step 4: Correr las pruebas**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test test/cercaIp.test.js
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test
```

Esperado: la primera, PASS con 9 pruebas. La segunda, `fail 0`.

- [ ] **Step 5: Commit**

```bash
git add server/src/routes/api.js server/test/cercaIp.test.js
git commit -m "Solo pasa lista quien sale por la red del salon

La comprobacion va despues del token y antes de la regla de dispositivo, asi
que un rechazo por la cerca no gasta el unico registro que ese telefono tiene
en la clase.

Sin ip_referencia no hay cerca y pasa cualquiera. El panel se entera de cada
rechazo por fuera_de_red, para que el profesor use el pase manual con quien
este sentado enfrente."
```

---

### Task 7: `tunel.js` — abrir y cerrar cloudflared

**Files:**
- Create: `server/src/tunel.js`
- Test: `server/test/tunel.test.js`
- Create: `server/test/helpers/cloudflaredFalso.js`
- Modify: `package.json` (raíz: entra `cloudflared`, sale `localtunnel`)

**Interfaces:**
- Consumes: nada.
- Produces:
  - `abrirTunel({ puerto, comando?, argumentos?, timeoutMs? }) -> Promise<{ url, cerrar }>`
  - `cerrarTunel() -> void` — cierra el último túnel abierto; segura de llamar dos veces.

- [ ] **Step 1: Crear el cloudflared falso**

Crear `server/test/helpers/cloudflaredFalso.js`:

```javascript
/**
 * Imita a cloudflared para que las pruebas no toquen la red.
 *
 * Se invoca como: node cloudflaredFalso.js <modo>
 *   url    - imprime el banner con una URL, como el binario real
 *   mudo   - no imprime nada y se queda vivo (vence el tiempo limite)
 *   muere  - se cae de inmediato con codigo 1
 */
const modo = process.argv[2];

if (modo === 'url') {
  process.stderr.write('2026-08-24T01:00:00Z INF Requesting new quick tunnel...\n');
  process.stderr.write('+---------------------------------------------+\n');
  process.stderr.write('|  https://prueba-passqr.trycloudflare.com     |\n');
  process.stderr.write('+---------------------------------------------+\n');
  setInterval(() => {}, 1000);
} else if (modo === 'mudo') {
  setInterval(() => {}, 1000);
} else {
  process.stderr.write('failed to connect\n');
  process.exit(1);
}
```

- [ ] **Step 2: Escribir las pruebas que fallan**

Crear `server/test/tunel.test.js`:

```javascript
import test, { describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirTunel, cerrarTunel } from '../src/tunel.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const FALSO = path.join(AQUI, 'helpers', 'cloudflaredFalso.js');

/**
 * El binario real no se toca: las pruebas lanzan un script de Node que imita
 * su salida. Asi corren igual en Windows, macOS y Linux, y sin internet.
 */
function conElFalso(modo, extra = {}) {
  return abrirTunel({
    puerto: 3001,
    comando: process.execPath,
    argumentos: [FALSO, modo],
    timeoutMs: 3000,
    ...extra
  });
}

describe('El tunel publico', () => {
  afterEach(() => cerrarTunel());

  test('devuelve la URL que imprime cloudflared', async () => {
    const tunel = await conElFalso('url');
    assert.equal(tunel.url, 'https://prueba-passqr.trycloudflare.com');
  });

  test('falla si la URL no aparece antes del tiempo limite', async () => {
    await assert.rejects(
      () => conElFalso('mudo', { timeoutMs: 300 }),
      /no anuncio ninguna URL/
    );
  });

  test('falla si el proceso muere antes de anunciar nada', async () => {
    await assert.rejects(() => conElFalso('muere'), /termino/);
  });

  test('cerrar dos veces no revienta', async () => {
    await conElFalso('url');
    cerrarTunel();
    cerrarTunel();
  });
});
```

- [ ] **Step 3: Correr las pruebas para ver que fallan**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test test/tunel.test.js
```

Esperado: FAIL, `Cannot find module '../src/tunel.js'`.

- [ ] **Step 4: Implementar**

Crear `server/src/tunel.js`:

```javascript
import { spawn } from 'node:child_process';

/**
 * El unico lugar que sabe de cloudflared.
 *
 * Existe porque la red del campus aisla clientes: el telefono del alumno no
 * alcanza al servidor por la LAN, asi que el trafico sale a internet y vuelve
 * por un tunel. Ver el ADR-26.
 *
 * El comando es inyectable para que las pruebas no toquen la red ni dependan
 * del binario, igual que redLocal.js recibe la tabla de interfaces.
 */

const URL_DEL_TUNEL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i;

let procesoActual = null;

export function cerrarTunel() {
  if (!procesoActual) return;
  const proceso = procesoActual;
  procesoActual = null;
  try {
    proceso.kill();
  } catch {
    // Ya estaba muerto: no hay nada que cerrar.
  }
}

export function abrirTunel({
  puerto,
  comando = 'cloudflared',
  argumentos = ['tunnel', '--url', `http://localhost:${puerto}`],
  timeoutMs = 20000
} = {}) {
  cerrarTunel();

  return new Promise((resolve, reject) => {
    let proceso;
    try {
      proceso = spawn(comando, argumentos, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      return reject(new Error(`No se pudo lanzar el tunel: ${err.message}`));
    }

    procesoActual = proceso;
    let resuelto = false;

    const terminar = (fn, valor) => {
      if (resuelto) return;
      resuelto = true;
      clearTimeout(reloj);
      fn(valor);
    };

    const reloj = setTimeout(() => {
      cerrarTunel();
      terminar(reject, new Error(`El tunel no anuncio ninguna URL en ${timeoutMs} ms.`));
    }, timeoutMs);

    // cloudflared escribe la URL en stderr; se leen los dos por si cambia.
    const mirar = (trozo) => {
      const encontrada = String(trozo).match(URL_DEL_TUNEL);
      if (encontrada) terminar(resolve, { url: encontrada[0], cerrar: cerrarTunel });
    };

    proceso.stdout.on('data', mirar);
    proceso.stderr.on('data', mirar);

    proceso.on('error', (err) => {
      cerrarTunel();
      terminar(reject, new Error(`No se pudo lanzar el tunel: ${err.message}`));
    });

    proceso.on('exit', (codigo) => {
      procesoActual = null;
      terminar(reject, new Error(`El tunel termino con codigo ${codigo} sin anunciar una URL.`));
    });
  });
}
```

- [ ] **Step 5: Correr las pruebas**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test test/tunel.test.js
```

Esperado: PASS, 4 pruebas.

- [ ] **Step 6: Cambiar la dependencia**

En el `package.json` de la raíz: quitar `"localtunnel": "^2.0.2"` de `devDependencies` y el script `"tunnel"`, y añadir a un bloque `dependencies` (crearlo si no existe) `"cloudflared": "^0.7.3"`. Luego:

```bash
npm install
```

- [ ] **Step 7: Commit**

```bash
git add server/src/tunel.js server/test/tunel.test.js server/test/helpers/cloudflaredFalso.js package.json package-lock.json
git commit -m "Abre un tunel publico con cloudflared

La red del campus aisla clientes: el telefono del alumno nunca alcanza al
servidor por la LAN, asi que el trafico sale a internet y vuelve.

El comando es inyectable, asi que las pruebas lanzan un script de Node que
imita la salida del binario: corren igual en Windows y en Mac, y sin red.

Sale localtunnel, que interponia una pagina pidiendo la IP publica del
visitante: con treinta alumnos son treinta personas atoradas."
```

---

### Task 8: El arranque levanta el túnel y el QR lo usa

**Files:**
- Modify: `scripts/arrancar.js`
- Modify: `server/src/routes/api.js` (`GET /network-info`)
- Modify: `client/src/components/TeacherDashboard.jsx` (efecto de `getNetworkInfo`, línea ~162)
- Modify: `server/test/networkInfo.test.js`

**Interfaces:**
- Consumes: `abrirTunel`, `cerrarTunel` de `server/src/tunel.js`.
- Produces: `GET /api/network-info` devuelve además `urlPublica: string | null`, leída de `process.env.URL_PUBLICA`.

- [ ] **Step 1: Escribir la prueba que falla**

Añadir a `server/test/networkInfo.test.js`, dentro del `describe` existente:

```javascript
  test('anuncia la URL publica cuando hay tunel', async () => {
    process.env.URL_PUBLICA = 'https://prueba-passqr.trycloudflare.com';
    try {
      const respuesta = await servidor.pedir('/api/network-info', {
        headers: { 'x-teacher-pin': PIN }
      });
      const cuerpo = await respuesta.json();
      assert.equal(cuerpo.urlPublica, 'https://prueba-passqr.trycloudflare.com');
    } finally {
      delete process.env.URL_PUBLICA;
    }
  });

  test('sin tunel la URL publica es null y la LAN sigue sirviendo', async () => {
    delete process.env.URL_PUBLICA;
    const respuesta = await servidor.pedir('/api/network-info', {
      headers: { 'x-teacher-pin': PIN }
    });
    const cuerpo = await respuesta.json();
    assert.equal(cuerpo.urlPublica, null);
    assert.ok(cuerpo.localIp);
  });
```

Ese archivo ya define `const PIN = '482913'` y una variable `servidor` en el `describe`; las dos pruebas nuevas los reutilizan tal cual.

- [ ] **Step 2: Correr la prueba para ver que falla**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test test/networkInfo.test.js
```

Esperado: FAIL, `urlPublica` es `undefined`.

- [ ] **Step 3: Implementar en el servidor**

En `server/src/routes/api.js`, en `GET /network-info`, añadir al objeto de la respuesta:

```javascript
      // El servidor no lanza el tunel ni lo conoce: solo repite lo que
      // arrancar.js le dijo. Asi sigue siendo probable sin procesos externos.
      urlPublica: process.env.URL_PUBLICA || null,
```

- [ ] **Step 4: Implementar en el cliente**

En `client/src/components/TeacherDashboard.jsx`, sustituir el cuerpo del `.then(info => ...)` del efecto que llama a `api.getNetworkInfo()`:

```javascript
    api.getNetworkInfo().then(info => {
      // Con tunel, la URL publica manda: es la unica que alcanza el telefono
      // del alumno cuando la red del salon aisla clientes. Ya trae protocolo y
      // no lleva puerto, asi que se usa tal cual.
      if (info?.urlPublica) {
        setNetworkBaseUrl(info.urlPublica);
      } else if (info?.localIp && info.localIp !== 'localhost') {
        // Respaldo por LAN: el puerto sale de esta misma pestana, porque es
        // donde vive el cliente.
        const puerto = window.location.port ? `:${window.location.port}` : '';
        setNetworkBaseUrl(`http://${info.localIp}${puerto}`);
      } else if (info?.fullBaseUrl) {
        setNetworkBaseUrl(info.fullBaseUrl);
      }
    }).catch(() => {});
```

- [ ] **Step 5: Implementar en el arranque**

En `scripts/arrancar.js`:

1. Añadir a las importaciones:

```javascript
import { abrirTunel, cerrarTunel } from '../server/src/tunel.js';
```

2. El servidor tiene que arrancar **después** del túnel, porque necesita `URL_PUBLICA` en su entorno. Reordenar `main()` así: antes del `spawn` del servidor, insertar

```javascript
  // El tunel primero: el servidor necesita la URL en su entorno, y el QR la
  // necesita desde el primer token. Ver el ADR-26.
  let urlPublica = null;
  paso('Abriendo el tunel publico (los alumnos entran por aqui)...');
  try {
    const tunel = await abrirTunel({ puerto: PUERTO });
    urlPublica = tunel.url;
  } catch (err) {
    // Sin tunel se sigue: en una red sin aislamiento la LAN alcanza, y sin
    // internet es lo unico que hay. Un problema de red no tumba una clase.
    console.warn(`\n⚠️  No se pudo abrir el tunel: ${err.message}`);
    console.warn('   Se sigue en modo LAN. Los alumnos solo podran entrar si');
    console.warn('   la red del salon permite el trafico entre dispositivos.\n');
  }
```

3. Pasar la URL al servidor, cambiando el `env` del `spawn`:

```javascript
    env: { ...process.env, PORT: String(PUERTO), ...(urlPublica ? { URL_PUBLICA: urlPublica } : {}) }
```

4. Cerrar el túnel al salir. Donde hoy está `process.on('SIGINT', () => servidor.kill('SIGINT'));`, dejar:

```javascript
  servidor.on('exit', (codigo) => {
    cerrarTunel();
    process.exit(codigo ?? 0);
  });
  process.on('SIGINT', () => {
    cerrarTunel();
    servidor.kill('SIGINT');
  });
```

5. En el resumen que se imprime al final, sustituir la línea de los alumnos:

```javascript
    console.log(`  Panel del profesor:  http://localhost:${PUERTO}`);
    if (urlPublica) {
      console.log(`  Para los alumnos:    ${urlPublica}`);
    } else {
      console.log(`  Para los alumnos:    http://${ip}:${PUERTO}  (solo LAN)`);
    }
```

- [ ] **Step 6: Correr las pruebas y verificar el arranque real**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test
```

Esperado: `fail 0`.

Después, desde la raíz y **sin sandbox de red**:

```bash
npm run iniciar
```

Esperado: baja el binario de `cloudflared` la primera vez, imprime una URL `https://...trycloudflare.com` y esa URL abre el panel desde fuera. Ctrl+C debe dejar cero procesos de `cloudflared` vivos.

- [ ] **Step 7: Commit**

```bash
git add scripts/arrancar.js server/src/routes/api.js server/test/networkInfo.test.js client/src/components/TeacherDashboard.jsx
git commit -m "El QR lleva la URL del tunel, y la LAN queda de respaldo

El tunel se abre antes que el servidor porque la URL viaja en su entorno, y
el QR la necesita desde el primer token.

Si el tunel falla el arranque no se cae: avisa y sigue en modo LAN, que es lo
unico que queda cuando no hay internet. Ctrl+C cierra los dos."
```

---

### Task 9: El panel muestra la cerca y los rechazos

**Files:**
- Modify: `client/src/components/TeacherDashboard.jsx` (estado, efecto de sockets ~línea 234-264, bloque de alertas ~línea 754)

**Interfaces:**
- Consumes: el evento `fuera_de_red` de la Task 6; el campo `cercaActiva` de la respuesta de `POST /api/sessions` (Task 5).
- Produces: nada que consuman tareas posteriores.

- [ ] **Step 1: Añadir el estado**

Junto a `const [networkBaseUrl, setNetworkBaseUrl] = useState(...)` (línea ~39):

```javascript
  const [redAlerts, setRedAlerts] = useState([]);
  const [cercaActiva, setCercaActiva] = useState(null);
```

- [ ] **Step 2: Escuchar el evento**

En el efecto de sockets, junto a `handleDeviceBlocked`:

```javascript
    const handleFueraDeRed = (payload) => {
      setRedAlerts(prev => [
        {
          id: `${payload.matricula}-${payload.timestamp}`,
          matricula: payload.matricula,
          hora: horaDeRegistro(payload.timestamp)
        },
        ...prev.filter(a => a.matricula !== payload.matricula)
      ].slice(0, 5));
    };
```

Y registrarlo y darlo de baja junto a los demás:

```javascript
    socket.on('fuera_de_red', handleFueraDeRed);
```

```javascript
      socket.off('fuera_de_red', handleFueraDeRed);
```

- [ ] **Step 3: Guardar si la clase quedó cercada**

En `handleStartAttendance` (línea ~270), donde hoy dice `setDeviceAlerts([]);` tras `api.createSession`, dejar el bloque así:

```javascript
      setActiveSession(created);
      setAttendances([]);
      setDeviceAlerts([]);
      setRedAlerts([]);
      setCercaActiva(Boolean(created.cercaActiva));
      loadInitialSessions();
```

- [ ] **Step 4: Pintar el aviso de cerca apagada**

Justo antes del bloque `{deviceAlerts.length > 0 && (`:

```jsx
              {/* La cerca no se pudo establecer: la lista se lee distinto */}
              {cercaActiva === false && (
                <div className="bg-slate-500/10 border border-slate-500/40 rounded-2xl p-4">
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    <span className="font-bold">Sin cerca de red en esta clase.</span> No se pudo
                    averiguar la IP del salon, asi que cualquiera con el codigo puede registrarse,
                    este o no en el aula.
                  </p>
                </div>
              )}
```

- [ ] **Step 5: Pintar los rechazos**

Después del bloque `{deviceAlerts.length > 0 && (...)}`:

```jsx
              {/* Rechazos de la cerca: normalmente alumnos con datos moviles */}
              {redAlerts.length > 0 && (
                <div className="bg-sky-500/10 border border-sky-500/40 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-sky-300 uppercase tracking-wider flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4" />
                      Fuera de la red del salon
                    </h4>
                    <button
                      onClick={() => setRedAlerts([])}
                      className="text-sky-400/70 hover:text-sky-200 transition"
                      title="Descartar alertas"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    {redAlerts.map((alerta) => (
                      <div key={alerta.id} className="text-[11px] leading-relaxed text-sky-100/90">
                        <span className="font-bold">{alerta.matricula}</span> intento registrarse a
                        las {alerta.hora} desde fuera de la red del salon.
                      </div>
                    ))}
                  </div>

                  <p className="text-[10px] text-sky-400/70">
                    Casi siempre es un alumno con datos moviles. Si esta en clase, registralo con el
                    Pase Manual.
                  </p>
                </div>
              )}
```

- [ ] **Step 6: Verificar que el cliente compila**

```bash
npm --prefix client run build
```

Esperado: build sin errores.

- [ ] **Step 7: Commit**

```bash
git add client/src/components/TeacherDashboard.jsx
git commit -m "El panel muestra los rechazos de la cerca y cuando no hay cerca

Un rechazo casi siempre es un alumno con datos moviles sentado en el salon,
asi que la alerta dice justo eso y remite al pase manual.

Cuando la cerca no se pudo establecer se dice en el panel: cambia como se lee
la lista, y callarlo daria una confianza que la clase no tiene."
```

---

### Task 10: Cerrar CORS

Pendiente 3 del traspaso. Con la LAN era discutible; con una URL pública en internet, no.

**Files:**
- Modify: `server/src/index.js`
- Test: `server/test/cors.test.js`

**Interfaces:**
- Consumes: `process.env.URL_PUBLICA`, puesta por `scripts/arrancar.js` (Task 8).
- Produces: `origenesPermitidos() -> string[] | '*'`, exportada desde `server/src/index.js`.

- [ ] **Step 1: Escribir la prueba que falla**

Crear `server/test/cors.test.js`:

```javascript
import test, { describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { origenesPermitidos } from '../src/index.js';

describe('Que origenes acepta el servidor', () => {
  afterEach(() => {
    delete process.env.URL_PUBLICA;
  });

  test('sin tunel acepta cualquiera, porque la LAN no tiene origen fijo', () => {
    delete process.env.URL_PUBLICA;
    assert.equal(origenesPermitidos(), '*');
  });

  test('con tunel acepta solo esa URL y localhost', () => {
    process.env.URL_PUBLICA = 'https://prueba-passqr.trycloudflare.com';
    const origenes = origenesPermitidos();
    assert.ok(origenes.includes('https://prueba-passqr.trycloudflare.com'));
    assert.ok(origenes.some((o) => o.includes('localhost')));
    assert.equal(origenes.includes('*'), false);
  });
});
```

- [ ] **Step 2: Correr la prueba para ver que falla**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test test/cors.test.js
```

Esperado: FAIL, `origenesPermitidos is not a function`.

- [ ] **Step 3: Implementar**

En `server/src/index.js`, antes de `const app = express();`:

```javascript
const PUERTO_PARA_CORS = process.env.PORT || 3001;

/**
 * Con tunel el origen es conocido y se cierra a el. Sin tunel se entra por la
 * IP de la LAN, que cambia de red en red y no se puede enumerar; ahi queda
 * abierto, como estaba, y la credencial del profesor es lo que protege.
 */
export function origenesPermitidos() {
  const publica = process.env.URL_PUBLICA;
  if (!publica) return '*';
  return [publica, `http://localhost:${PUERTO_PARA_CORS}`, `http://127.0.0.1:${PUERTO_PARA_CORS}`];
}
```

Y usarla en los dos sitios donde hoy dice `origin: '*'` — el `app.use(cors({...}))` y el `new Server(server, { cors: {...} })`:

```javascript
  origin: origenesPermitidos(),
```

- [ ] **Step 4: Correr las pruebas**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test test/cors.test.js
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test
```

Esperado: la primera, PASS con 2 pruebas. La segunda, `fail 0`.

Importar `src/index.js` desde una prueba arranca el servidor y deja el proceso vivo. Si `node --test` se queda colgado en este archivo, mover `origenesPermitidos` a `server/src/corsOrigenes.js`, importarla en `index.js` y apuntar la prueba ahí. Es la salida correcta, no un parche.

- [ ] **Step 5: Commit**

```bash
git add server/src/index.js server/test/cors.test.js
git commit -m "Cierra CORS a la URL del tunel

Con la LAN el origen cambiaba de red en red y no se podia enumerar. Con una
URL publica en internet si se puede, y dejarlo en * ya no se defiende."
```

---

### Task 11: ADRs, documentación y traspaso

**Files:**
- Modify: `BITACORA.md` (ADR-26 y ADR-27)
- Modify: `CLAUDE.md` (sección "Donde viven las decisiones")
- Modify: `README.md` (cómo se arranca y qué ve el alumno)
- Modify: `docs/traspaso-2026-08-23.md` (marcar pendientes cerrados)

**Interfaces:**
- Consumes: todo lo anterior.
- Produces: nada.

- [ ] **Step 1: Escribir los ADRs**

Al final de `BITACORA.md`:

```markdown
* **ADR-26:** **La red del campus aisla clientes; el transporte pasa a un tunel:** en `.:PC Puma FI:.` la maquina recibe una IP `10.x` con mascara `/8`, asi que cree que todo `10.x.x.x` esta en el mismo segmento y busca al telefono por ARP en vez de pasar por el gateway. El punto de acceso descarta ese ARP: sin respuesta no hay ruta y el navegador del alumno muestra `ERR_ADDRESS_UNREACHABLE`. **No es el firewall**, que produciria `ERR_CONNECTION_TIMED_OUT`; el paquete nunca llega. Verificado en vivo: el servidor escucha en `0.0.0.0:3001` y responde por las tres direcciones desde la propia maquina. Como afecta a los treinta alumnos y no solo a un telefono de prueba, el transporte pasa a un tunel publico de `cloudflared`, que entra por `npm install` en las tres plataformas. La LAN no se elimina: queda como respaldo para redes sin aislamiento y para cuando no hay internet. De regalo, el HTTPS del tunel resuelve el ADR-14: el escaner integrado por fin tiene contexto seguro.
* **ADR-27:** **Cerca por IP publica:** la LAN funcionaba como cerca geografica — para registrarte tenias que estar en el campus. Con transporte por internet esa cerca desaparece y una foto del QR por WhatsApp alcanza dentro de los 8 segundos de vida del token. Cada sesion guarda la IP publica desde la que se dio la clase y solo se acepta a quien salga por ella. Decision consciente de Aldo con su costo sobre la mesa: **los alumnos con datos moviles seran rechazados**, y la salida es el pase manual, que ya existia. Dos detalles que la harian decorativa si se hicieran mal: `CF-Connecting-IP` solo se respeta cuando la conexion entra por loopback, porque el tunel corre en la misma maquina y desde cualquier otro origen ese encabezado lo escribe quien quiera; y las IPv6 se comparan por prefijo `/64`, porque cada dispositivo tiene la suya y comparandolas enteras la cerca rechazaria a todos. Si no se puede averiguar la IP, la sesion queda **sin cerca** y el panel lo dice: bloquear a un grupo entero por un problema de red seria peor que un colado. Limite conocido: cerca el campus, no el salon.
```

- [ ] **Step 2: Actualizar `CLAUDE.md`**

En la sección "Donde viven las decisiones", añadir:

```markdown
- `server/src/redLocal.js` — **el único lugar** que decide cuál es la IP de la LAN. Esa IP viaja
  en el QR. Recibe la tabla de interfaces como parámetro para poder probar macOS desde Windows.
- `server/src/tunel.js` — **el único lugar** que sabe de `cloudflared`. El servidor no lo lanza ni
  lo conoce: `scripts/arrancar.js` abre el túnel y le pasa la URL por `URL_PUBLICA`.
- `server/src/ipPublica.js` — de dónde viene una petición, y la cerca del ADR-27.
  `CF-Connecting-IP` solo se respeta desde loopback; `X-Forwarded-For`, nunca. Si se relaja eso,
  la cerca deja de servir para lo único que existe.
```

- [ ] **Step 3: Actualizar `README.md`**

Donde explique cómo se arranca y qué ve el alumno: el QR lleva ahora una URL `https://...trycloudflare.com` que cambia en cada arranque; el alumno entra por internet, no por la red local; y si el túnel no abre, el sistema sigue en modo LAN.

- [ ] **Step 4: Cerrar pendientes en el traspaso**

En `docs/traspaso-2026-08-23.md`, en "Pendientes", marcar como resueltos el 1 (la prueba con el celular, ahora posible por el túnel), el 3 (CORS) y el 4 (escáner por HTTPS), cada uno apuntando al ADR que lo cerró. El 2 (despliegue en la nube) sigue abierto y ahora es menos urgente: el túnel cubre el caso de uso sin servidor que mantener.

- [ ] **Step 5: Correr todo y confirmar**

```bash
cd server && ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test
```

Esperado: `fail 0`.

```bash
git add BITACORA.md CLAUDE.md README.md docs/traspaso-2026-08-23.md
git commit -m "Documenta el tunel y la cerca por IP

ADR-26 y ADR-27, con el diagnostico de por que la LAN no sirve en el campus y
el costo aceptado de la cerca. Cierra los pendientes 1, 3 y 4 del traspaso."
```

---

## Verificación final, la que las pruebas no pueden dar

Los tres bugs que de verdad dolieron en este proyecto (horas corridas seis horas, el QR que nunca cargaba, `server/.env` fantasma) salieron ejecutando el sistema, no probándolo.

- [ ] Arrancar con `npm run iniciar` en Windows. El túnel abre, el QR lleva la URL pública.
- [ ] Escanear con un teléfono **en datos móviles**: debe cargar la página y ser **rechazado** por la cerca, con el aviso apareciendo en el panel.
- [ ] Registrar a ese alumno con el pase manual y ver que queda como `manual` en el panel, en el CSV y en el Excel.
- [ ] Escanear con un teléfono **en la misma red que la laptop**: debe registrarse.
- [ ] Ctrl+C: ningún proceso de `cloudflared` queda vivo.
- [ ] Repetir el arranque en la Mac del profesor con `iniciar.command`.
- [ ] Verificar que `server/data/attendance.db` conserva las clases y asistencias anteriores tras la migración.
