# Transporte por túnel y cerca por IP pública

Diseño del 24 de agosto de 2026. Sustituye la LAN como transporte principal del pase de lista.

## El problema

PassQR asume que el teléfono del alumno alcanza al servidor del profesor por la red local. En
`.:PC Puma FI:.`, el WiFi de la Facultad de Ingeniería, eso no ocurre.

La máquina del profesor recibe `10.104.131.25` con máscara `/8`, así que considera que todo
`10.x.x.x` está en el mismo segmento. El teléfono, en la misma red, tampoco consulta al gateway:
emite un ARP preguntando por `10.104.131.25`. El punto de acceso aísla clientes y descarta ese
ARP. Sin respuesta no hay ruta, y el navegador del alumno muestra `ERR_ADDRESS_UNREACHABLE`.

Verificado en vivo el 24 de agosto: el servidor escucha en `0.0.0.0:3001`, responde `200` en
`localhost`, en `127.0.0.1` y en `10.104.131.25` desde la propia máquina, y `redLocal.js` elige
la IP correcta. El código está bien; el paquete del alumno nunca llega.

**No es el firewall de Windows.** Un firewall filtra y produce `ERR_CONNECTION_TIMED_OUT`. El
error observado es `EHOSTUNREACH`, o sea que el ARP no se resolvió. Ninguna regla de entrada
arregla esto.

Y no afecta solo a un teléfono de prueba: afecta a los treinta alumnos del salón. En esa red el
modo LAN no está degradado, está muerto.

## Restricciones

De la conversación de diseño con Aldo:

1. **Los alumnos llegan por PC Puma FI y por datos móviles**, ambas cosas a la vez en el mismo
   salón. Lo único que comparten con certeza es internet, no la red local.
2. **Sin filas.** Los alumnos pasan lista en paralelo mientras arranca la clase. Esto descarta
   invertir el escaneo (que el profesor lea el QR de cada alumno con la cámara de su laptop),
   que era la única alternativa sin red del lado del alumno.
3. **Sin costo ni mantenimiento.** Nada de servidores de paga ni servicios que haya que vigilar.
   Esto descarta desplegar en la nube.
4. **Difícil hacer trampa.** Decisión explícita de Aldo tras conocer el costo: bloquear, no solo
   marcar.
5. **Windows, macOS y Linux.** El profesor al que se le va a mostrar el sistema trabaja en Mac.
   Nada que obligue a instalar binarios a mano.

## Lo que este diseño no hace

- No elimina la LAN. Queda como respaldo: sin internet o en una red sin aislamiento, es el único
  modo posible.
- No migra SQLite ni despliega nada. Los datos siguen en el disco del profesor.
- No añade interruptores de configuración. El pase manual, que ya existe, cubre las excepciones.

## Sección 1 — Transporte: el túnel

### `server/src/tunel.js` (nuevo)

Único lugar que sabe de `cloudflared`, siguiendo la regla que ya cumplen `autenticacion.js`
(quién es el profesor) y `redLocal.js` (cuál es la IP de la LAN): una decisión, un lugar.

- `abrirTunel({ puerto, comando })` — lanza `cloudflared tunnel --url http://localhost:<puerto>`,
  lee su salida hasta encontrar `https://<algo>.trycloudflare.com` y la devuelve. Si en 20
  segundos no aparece, falla explícito. `comando` es inyectable para que las pruebas no dependan
  de la red.
- `cerrarTunel()` — mata el proceso hijo. Enganchado a `SIGINT` para que Ctrl+C no deje un túnel
  colgado.

### Quién lo arranca

`scripts/arrancar.js`, después de que el servidor conteste `/api/health` — el punto donde hoy
imprime la IP de la LAN.

La URL llega al servidor por la variable de entorno `URL_PUBLICA`. **El servidor no lanza el
túnel ni lo conoce**; solo repite lo que le dijeron. Así sigue siendo probable sin procesos
externos.

### Cómo llega al QR

`GET /api/network-info` devuelve un campo nuevo `urlPublica`. El cliente lo prefiere sobre
`localIp` cuando existe.

El túnel rompe el armado actual de la URL en dos puntos: la URL pública no lleva puerto y es
HTTPS, mientras que hoy `TeacherDashboard.jsx` concatena `http://${info.localIp}${puerto}`. Con
`urlPublica` presente, ese cálculo se salta entero.

Sin túnel, todo se comporta como hoy.

### Fallo del túnel: no fatal

Si `cloudflared` no puede bajar su binario, no hay internet o Cloudflare falla, el arranque no se
cae: avisa en consola, sigue en modo LAN y el profesor decide. Misma filosofía que
`registroCsv.js`: un problema de red no puede tumbar un pase de lista.

### Dependencias

Entra `cloudflared` (npm, `^0.7.3`) en la raíz; baja el binario que corresponde a cada
plataforma, así que el botón sigue siendo un botón en Windows, macOS y Linux.

Sale `localtunnel`, que ya estaba en `devDependencies` y no se usará: interpone una página que
pide la IP pública del visitante antes de dejar pasar. Con treinta alumnos son treinta personas
atoradas en una pantalla que no entienden.

### Efecto colateral

HTTPS gratis cierra el pendiente 4 del traspaso: el escáner integrado (`html5-qrcode`) necesita
contexto seguro para `getUserMedia`, y por `http://192.168.x.x` nunca lo tuvo.

## Sección 2 — Cerca por IP pública

Con transporte por internet desaparece la cerca geográfica que daba la LAN. Antes había que estar
en el campus para registrarse; ahora un alumno ausente al que le manden una foto del QR por
WhatsApp tiene los 8 segundos de vida del token para usarla, y eso alcanza.

### `server/src/ipPublica.js` (nuevo)

Único lugar que decide de dónde viene una petición.

`ipDeLaPeticion(req)` confía en el encabezado `CF-Connecting-IP` **solo cuando la conexión entra
por loopback**, porque el túnel corre en la misma máquina y se conecta a `localhost:3001`.
Cualquier otro origen lo ignora y usa `req.socket.remoteAddress`. Sin esa condición, cualquiera
que alcance el puerto directo puede escribir el encabezado que quiera y la cerca es decorativa.

`X-Forwarded-For` no se usa nunca: es el más fácil de falsificar y no aporta nada que
`CF-Connecting-IP` no dé.

Normaliza dos casos que rompen la comparación en silencio:

- IPv4 mapeadas a IPv6 (`::ffff:10.0.0.1`) se comparan como `10.0.0.1`.
- IPv6 se compara por prefijo `/64`, no completa. Cada dispositivo del campus tiene dirección
  IPv6 propia; comparándolas enteras la cerca rechaza a todos.

`mismaRed(a, b)` encapsula esa comparación.

### De dónde sale la IP de referencia

El instinto es tomarla de la petición del profesor al crear la sesión. **No sirve**: el profesor
abre el panel en `localhost:3001`, sin pasar por el túnel, así que el servidor ve `127.0.0.1` y
eso no coincide con ningún alumno.

En su lugar, al crear la sesión el servidor consulta su propia IP pública contra un servicio
externo (`api.ipify.org` o equivalente) y la guarda en la sesión. Esa es la IP por la que sale la
laptop del profesor, que es la que comparten todos los alumnos conectados a PC Puma FI.

El `fetch` es inyectable para las pruebas.

**Si la consulta falla, la cerca queda apagada para esa sesión** (`ip_referencia` en `NULL`) y el
panel lo dice explícitamente. Nunca al revés: una cerca que no sabe contra qué comparar no puede
rechazar a nadie. Bloquear al grupo entero por un problema de red sería el peor resultado
posible.

### Qué pasa en el registro

En `POST /attendances/scan`, después de validar el token rotatorio y antes de la regla de
dispositivo del ADR-12: si la sesión tiene `ip_referencia` y la del alumno no coincide, se
responde `403` con un mensaje que explica que está fuera de la red del salón, y se emite
`fuera_de_red` al panel — mismo patrón que `device_blocked`.

Un `403` de la cerca **no** consume la regla de "un dispositivo, una matrícula": el registro no
llegó a existir.

### Alumnos con datos móviles

Serán rechazados. Es el costo conocido y aceptado de esta opción: quien sale por Telcel o AT&T
nunca comparte la IP pública del profesor.

La salida es el **pase manual**, que ya existe. El profesor ve en el panel quién fue rechazado y
con qué matrícula; si el alumno está sentado enfrente, lo pasa a mano y queda registrado como
`manual`, que es exactamente lo que es.

### Límites honestos de esta cerca

- **Cerca el campus, no el salón.** Un alumno en la cafetería o en otro edificio sale por la
  misma IP pública y se registra sin problema.
- **El NAT del campus puede ser un pool de varias IPs públicas.** Si se observa que alumnos
  presentes son rechazados, la comparación se afloja a prefijo `/24`. No se implementa por
  adelantado: primero hay que ver el comportamiento real de la red.
- **Ata al profesor a la red.** Si un día da clase desde su hotspot con los alumnos en campus, la
  referencia queda mal y rechaza al grupo entero. El panel debe mostrar siempre la cerca activa y
  contra qué compara.

## Sección 3 — Datos y panel

### Base de datos

Dos columnas nuevas:

- `sessions.ip_referencia TEXT` — IP pública del salón; `NULL` significa cerca apagada.
- `attendances.ip_publica TEXT` — desde dónde entró cada registro, para poder auditar después.

`db.js` usa `CREATE TABLE IF NOT EXISTS`, que no toca tablas ya creadas, y las bases existentes
tienen clases y asistencias reales que no se pueden recrear. Hace falta una migración idempotente:
leer `PRAGMA table_info` y ejecutar `ALTER TABLE ADD COLUMN` solo si la columna falta. Corre al
arrancar; en una instalación nueva no hace nada porque las columnas ya vienen en el `CREATE
TABLE`.

`ip_referencia` no sale nunca en respuestas al alumno: se filtra junto a `sinLlave()`, que ya es
el lugar donde se decide qué de una sesión es publicable.

### Panel del profesor

1. El banner de la clase muestra la **URL pública** en vez de la IP local, y si la cerca está
   activa o apagada. Cuando está apagada lo dice fuerte: cambia cómo se interpreta la lista.
2. Los rechazos por `fuera_de_red` aparecen en vivo con matrícula y hora, junto a los
   `device_blocked` que ya se muestran. Cada uno con botón de **pase manual** que llega con la
   matrícula ya escrita, porque cuando esto pasa el alumno está enfrente esperando.
3. El QR codifica la URL pública, vía el `networkBaseUrl` que ya existe.

### CORS

Hoy `origin: '*'` en la API y en Socket.IO, por separado (pendiente 3 del traspaso). Con la LAN
era discutible; con una URL pública en internet ya no. Se cierra a la URL del túnel más
`localhost`.

### Sin cambios

CSV, Excel, reportes, credencial y token rotatorio. La cerca es una comprobación más en un camino
que ya existe, no un flujo nuevo.

## Sección 4 — Pruebas

La lección del ADR-23 manda: aquellas pruebas de socket cubrían con esmero el único camino que ya
no se usaba. Cada prueba nueva corre contra el camino real.

Todas con `ATTENDANCE_DB_PATH` temporal, sin excepción.

### `ipPublica.js` — unitarias puras

- `CF-Connecting-IP` se respeta cuando el socket viene de loopback.
- **Se ignora cuando viene de cualquier otro origen.** Esta es la prueba que impide que la cerca
  sea decorativa.
- `X-Forwarded-For` nunca se usa, ni siquiera desde loopback.
- `::ffff:10.0.0.1` se compara igual que `10.0.0.1`.
- Dos IPv6 del mismo `/64` coinciden; de `/64` distinto, no.

### `tunel.js` — sin red de verdad

Las pruebas le pasan como `comando` un script de Node que imita la salida de `cloudflared`: uno
que imprime el banner con la URL, otro que no imprime nada (vence el tiempo límite), otro que
muere de inmediato. Corren igual en Windows y en macOS.

### Descubrimiento de la IP pública

Con `fetch` inyectable. La prueba clave: **si falla, la sesión queda sin cerca y nadie es
rechazado.** Es el fallo que más caro sale si se implementa al revés.

### `POST /attendances/scan` contra el servidor real

- Misma IP que la referencia: `201`.
- IP distinta: `403`, y el panel recibe `fuera_de_red`.
- Sesión con `ip_referencia` en `NULL`: todos pasan.
- El `403` de la cerca no consume la regla de un dispositivo por matrícula.

### Migración

Crear una base con el esquema viejo, poblarla, migrar, y verificar que las columnas están, que
los datos siguen ahí, y que correrla otra vez no rompe nada.

### Lo que las pruebas no pueden decir

Que funcione en el salón. Los tres bugs que de verdad dolieron (horas corridas seis horas, el QR
que nunca cargaba, `server/.env` fantasma) salieron ejecutando el sistema, no probándolo. La
verificación real es una clase con teléfonos de verdad.

## ADRs a escribir al implementar

Continúan la numeración de `BITACORA.md`, que va en el 23. Los dos primeros documentan trabajo ya
hecho que sigue sin confirmar en el árbol:

- **ADR-24** — La IP de la LAN se decide en un solo lugar (`redLocal.js`). Estaba escrita dos
  veces con reglas distintas y una IP de respaldo en duro.
- **ADR-25** — Soporte de macOS y fallo de instalación legible (`iniciar.command`, `.gitattributes`
  con `eol=lf`, `consejoDeInstalacion.js`, `better-sqlite3` a `^12.11.1`).
- **ADR-26** — La red del campus aísla clientes: el transporte pasa a un túnel público y la LAN
  queda como respaldo.
- **ADR-27** — Cerca por IP pública, con su costo aceptado y sus límites.
