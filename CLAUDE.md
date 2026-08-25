# PassQR — notas para trabajar en este repositorio

Pase de lista con QR dinámico (TOTP) para aulas. `server/` es Node/Express + Socket.IO +
better-sqlite3; `client/` es React 19 + Vite 6 + Tailwind 4.

**Antes de tocar nada, lee `docs/traspaso-2026-08-23.md`**: explica el estado actual, por qué
las cosas están como están, y qué quedó pendiente.

## Cómo se arranca

```bash
npm run iniciar     # uso normal: un proceso, un puerto (3001), sirve API y aplicación juntas
npm run dev         # desarrollo: servidor en 3001 + Vite en 5173 con recarga en caliente
npm test            # 198 pruebas con node:test
```

`iniciar.bat` (doble clic) hace lo mismo que `npm run iniciar`.

## Reglas duras

**Nunca corras las pruebas sin `ATTENDANCE_DB_PATH`.** Una vez se corrieron contra
`server/data/attendance.db` y borraron sesiones y asistencias reales. El helper
`server/test/helpers/servidorDePrueba.js` ahora aborta si la base, el CSV o la credencial
abiertos no son los temporales, pero no te confíes:

```bash
ATTENDANCE_DB_PATH="$(mktemp -d)/p.db" node --test    # dentro de server/
```

**Nunca uses `git add -A` a ciegas.** Este proyecto genera archivos con datos reales mientras
se usa: `server/data/attendance.db`, `server/data/credencial.json` y `registros/*.csv` (nombres
y matrículas de alumnos). Están en `.gitignore`, pero el repositorio es **público**: revisa
`git status` antes de confirmar. El `credencial.json` ya se coló una vez en un commit local.

**Nunca pongas `console.log` en código que corra bajo pruebas.** `node --test` usa el stdout de
cada proceso hijo como canal de protocolo y se corrompe bajo carga
(`Unable to deserialize cloned data`). Usa `server/src/registro.js`, que se calla solo al
detectar `NODE_TEST_CONTEXT`.

**No firmes los commits como IA.** Ni `Co-Authored-By`, ni menciones a Claude o Anthropic.

## Donde viven las decisiones

- `server/src/autenticacion.js` — **el único lugar** que decide quién es el profesor. La API y
  los sockets lo usan. Si cambias la autenticación, cámbiala aquí: cuando la API y el socket
  decidían por separado, el QR dejó de cargar sin que ninguna prueba lo notara.
- `server/src/credencial.js` — la credencial que elige el profesor (PIN de 6 dígitos o
  contraseña de 8+), hasheada con scrypt y sal en `server/data/credencial.json`.
- `server/src/horas.js` y `client/src/services/horas.js` — SQLite guarda `CURRENT_TIMESTAMP` en
  UTC **sin marca de zona**. Nunca hagas `new Date(fila.timestamp)` directo: lo interpreta como
  hora local y las horas salen corridas. Usa `horaDeRegistro()`.
- `server/src/registroCsv.js` — espejo en texto de las asistencias. Solo anexa, nunca reescribe.
  Si falla, se registra el error y la asistencia igual queda en SQLite: un problema de disco no
  puede tumbar un pase de lista.
- `server/src/clienteEstatico.js` — Express sirve `client/dist` después de `/api`, con fallback
  al `index.html`. Por eso hay un solo puerto.
- `server/src/redLocal.js` — **el único lugar** que decide cuál es la IP de la LAN. Esa IP viaja
  en el QR. Recibe la tabla de interfaces como parámetro para poder probar macOS desde Windows.
- `server/src/tunel.js` — **el único lugar** que sabe de `cloudflared`. El servidor no lo lanza ni
  lo conoce: `scripts/arrancar.js` abre el túnel y le pasa la URL por `URL_PUBLICA`.
- `server/src/ipPublica.js` — de dónde viene una petición, y la cerca del ADR-27.
  `CF-Connecting-IP` solo se respeta desde loopback; `X-Forwarded-For`, nunca. Si se relaja eso,
  la cerca deja de servir para lo único que existe.

## Historial de decisiones

`BITACORA.md` lleva 28 ADRs numerados con el porqué de cada decisión, incluidas las
vulnerabilidades corregidas. Si tomas una decisión de diseño, agrega el ADR siguiente.
