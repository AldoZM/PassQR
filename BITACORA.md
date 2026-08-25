---
title: Bitácora de Desarrollo - Sistema de Asistencias QR Dinámico
date: 2026-08-20
author: Aldo Zetina & Antigravity
status: MVP Funcional, endurecido y con pruebas
tags:
  - proyecto/asistencia-qr
  - arquitectura/fullstack
  - metodologia/totp
  - bitacora/obsidian
  - obsidian/nodes
---

# 🧠 Mapa de Nodos del Proyecto (Graph View)

```mermaid
graph TD
    classDef main fill:#4f46e5,stroke:#818cf8,stroke-width:2px,color:#fff;
    classDef problem fill:#e11d48,stroke:#fda4af,stroke-width:1px,color:#fff;
    classDef solution fill:#059669,stroke:#6ee7b7,stroke-width:1px,color:#fff;
    classDef tech fill:#0284c7,stroke:#7dd3fc,stroke-width:1px,color:#fff;
    classDef flow fill:#d97706,stroke:#fde68a,stroke-width:1px,color:#fff;

    N0["[[00_Nodo_Central_Proyecto]]"]:::main
    
    %% Nodos de Problema
    N1["[[01_Problematica_Google_Forms]]"]:::problem
    
    %% Nodos de Solución y Core
    N2["[[02_Propuesta_Valor_1_Clic]]"]:::solution
    N3["[[03_Mecanismo_Anti_Fraude_TOTP]]"]:::solution
    
    %% Nodos de Arquitectura Técnica
    N4["[[04_Arquitectura_Backend]]"]:::tech
    N5["[[05_Arquitectura_Frontend]]"]:::tech
    N6["[[06_Base_Datos_SQLite]]"]:::tech
    
    %% Nodos de Flujo de Usuario
    N7["[[07_Flujo_Profesor_Proyector]]"]:::flow
    N8["[[08_Flujo_Alumno_Camara]]"]:::flow
    N9["[[09_Generador_Excel_Nativo]]"]:::solution
    N10["[[10_Despliegue_Nube_Futuro]]"]:::main

    N0 --> N1
    N0 --> N2
    N1 -->|Justifica| N2
    N2 --> N3
    N0 --> N4
    N0 --> N5
    N4 --> N6
    N2 --> N7
    N2 --> N8
    N7 --> N9
    N0 --> N10
```

---

## 📌 Índice de Nodos Relacionados

- [[01_Problematica_Google_Forms]] - Diagnóstico inicial del problema en el aula.
- [[02_Propuesta_Valor_1_Clic]] - Filosofía de mínima fricción para el profesor.
- [[03_Mecanismo_Anti_Fraude_TOTP]] - Explicación matemática del token rotativo.
- [[04_Arquitectura_Backend]] - Servidor Node.js, Express y WebSockets.
- [[05_Arquitectura_Frontend]] - Interfaz React 19, Tailwind CSS 4 y modo proyector.
- [[06_Base_Datos_SQLite]] - Estructura de tablas para alumnos, clases y asistencias.
- [[07_Flujo_Profesor_Proyector]] - Ciclo de 3 pasos: Elegir Grupo ➔ Proyectar ➔ Descargar Excel.
- [[08_Flujo_Alumno_Camara]] - Apertura de cámara nativa o web, detección de matrícula y confeti.
- [[09_Generador_Excel_Nativo]] - Especificación del reporte `.xlsx` formateado.
- [[10_Despliegue_Nube_Futuro]] - Opciones de hosting gratuito permanente (Vercel / Render).

---

## 🔴 [[01_Problematica_Google_Forms]]
> [!CAUTION]
> **El problema con el pase de lista tradicional:**
> 1. **Pase de lista fantasma:** El enlace de Google Forms se comparte en grupos de WhatsApp a personas que no fueron al salón.
> 2. **Falta de sincronización temporal:** No hay forma de validar si el formulario se llenó al minuto 5 o al minuto 50 desde casa.
> 3. **Carga administrativa manual:** El profesor pierde tiempo organizando hojas de cálculo desordenadas y cruzando matrículas a mano.

---

## 🟢 [[02_Propuesta_Valor_1_Clic]]
> [!SUCCESS]
> **Filosofía de Diseño: "Cero Fricción para el Profesor"**
> * No requiere configuraciones de red complejas ni conocimientos técnicos.
> * El profesor solo realiza 2 acciones en toda su clase:
>   1. `[ Iniciar Pase de Lista ]`
>   2. `[ Terminar y Descargar Excel ]`

---

## 🛡️ [[03_Mecanismo_Anti_Fraude_TOTP]]
> [!IMPORTANT]
> **Algoritmo de Rotación de Tokens Criptográficos (TTL: 8s)**
> 
> ```mermaid
> sequenceDiagram
>     autonumber
>     Profesor (Pantalla)->>Backend: Solicita token para ventana de tiempo T
>     Backend-->>Profesor (Pantalla): Genera HMAC(SecretKey, SessionID + Ventana)
>     Profesor (Pantalla)->>Profesor (Pantalla): Muestra QR estático que cambia cada 8s
>     Alumno (Celular)->>Backend: Envía token escaneado + Matrícula
>     Backend->>Backend: Valida Ventana(T) o Ventana(T-1) [Tolerancia de red]
>     Backend-->>Alumno (Celular): ✅ Asistencia Aprobada
> ```
> * **Imposibilita compartir capturas:** Si alguien toma una foto y la envía por chat, el código ya expiró antes de que la otra persona lo abra.
> * **Huella de dispositivo:** El navegador guarda la matrícula para evitar que 1 alumno registre a 5 compañeros seguidos desde el mismo móvil.

---

## ⚙️ [[04_Arquitectura_Backend]]
* **Tecnología:** Node.js + Express (ES Modules).
* **Comunicación en Vivo:** `socket.io` emite eventos `new_attendance` en milisegundos.
* **Archivos Clave:**
  * `server/src/index.js` ➔ Servidor HTTP y loop de emisión de tokens.
  * `server/src/tokenManager.js` ➔ Generación de firmas HMAC SHA-256.
  * `server/src/routes/api.js` ➔ Rutas REST y exportador de Excel.

---

## 🎨 [[05_Arquitectura_Frontend]]
* **Tecnología:** React 19 + Vite 6 + Tailwind CSS 4 + Lucide Icons.
* **Librerías de Visión & Interacción:**
  * `qrcode.react` ➔ Renderizado del QR nítido y estático para proyector.
  * `html5-qrcode` ➔ Lector de cámara móvil integrado en el navegador.
  * `canvas-confetti` ➔ Micro-interacción de éxito al confirmar asistencia.
* **Archivos Clave:**
  * `client/src/components/TeacherDashboard.jsx` ➔ Panel del profesor simplificado.
  * `client/src/components/StudentView.jsx` ➔ Vista móvil del alumno con persistencia de matrícula.
  * `client/src/components/QRScannerModal.jsx` ➔ Modal de cámara responsiva.

---

## 🗄️ [[06_Base_Datos_SQLite]]
Ubicación del archivo local: `server/data/attendance.db`

```mermaid
erDiagram
    STUDENTS ||--o{ ATTENDANCES : registra
    SESSIONS ||--o{ ATTENDANCES : contiene

    STUDENTS {
        int id PK
        string matricula UK "Ej. 315565432"
        string name "Nombre del alumno"
        string group_id "Grupo 1 al 10"
        datetime created_at
    }

    SESSIONS {
        string id PK "Ej. SES-FEE64B14"
        string subject "Materia"
        string group_id "Grupo 1 al 10"
        string date "Fecha"
        string secret_key "Llave HMAC"
        int is_active "1 activa, 0 cerrada"
        int rotation_interval "8 segundos"
    }

    ATTENDANCES {
        int id PK
        string session_id FK
        string matricula FK
        string name
        datetime timestamp
        string status "present, late, manual"
    }
```

---

## 👨‍🏫 [[07_Flujo_Profesor_Proyector]]
1. **Paso 1: Selección de Grupo:**
   * Elige en el menú desplegable: `Grupo 1` a `Grupo 10`.
   * Clic en **`▶️ Iniciar Pase de Lista`**.
2. **Paso 2: Modo Proyector:**
   * El proyector muestra el QR nítido con el enlace de la clase.
   * Ve subir en vivo el contador: **`18 Alumnos Registrados`**.
   * Dispone del botón **`+ Pase Manual`** para casos excepcionales (sin batería).
3. **Paso 3: Cierre y Descarga:**
   * Clic en **`📥 Terminar y Descargar Excel`**.

---

## 📱 [[08_Flujo_Alumno_Camara]]
1. **Cámara Nativa (Cero Apps):**
   * Abre la cámara normal de su iPhone o Android.
   * Apunta al proyector y toca el enlace sugerido en pantalla.
2. **Confirmación:**
   * Si ya tiene su matrícula guardada en el navegador: **Pase en 1 segundo con confeti**.
   * Si es su primer día: Ingresa su matrícula una sola vez (se guarda en `localStorage`).

---

## 📊 [[09_Generador_Excel_Nativo]]
* Generado mediante SheetJS (`xlsx`) con formato listo para el profesor:
  * Columna 1: `No.`
  * Columna 2: `Matrícula` (ej. 315565432)
  * Columna 3: `Nombre del Alumno`
  * Columna 4: `Grupo` (ej. Grupo 1)
  * Columna 5: `Estado` (`PRESENTE`, `RETARDO`, `FALTA`)
  * Columna 6: `Hora de Registro` (ej. 08:04:12 p. m.)
  * Columna 7: `Fecha`

---

## 🚀 [[10_Despliegue_Nube_Futuro]]
> [!TIP]
> **Para uso final en el salón sin abrir terminales en la laptop del profesor:**
> * **Frontend:** Vercel / Netlify (gratis).
> * **Backend & DB:** Render / Railway o Supabase PostgreSQL (gratis).
> * **Resultado:** El profesor solo abre un marcador de Google Chrome (`https://asistencia.mi-universidad.edu`) y lo proyecta directamente.

---

## 📝 Registro de Decisiones de Diseño (ADR)
* **ADR-01:** Se eliminó la animación de pulso/brillo del QR para garantizar que las cámaras de los alumnos enfoquen al instante sin retraso óptico.
* **ADR-02:** Se transformó el campo de grupos en un selector fijo del `Grupo 1` al `Grupo 10` para evitar errores tipográficos del docente.
* **ADR-03:** Se codificó la URL web directa dentro del QR para permitir que cualquier cámara nativa de smartphone abra el portal sin necesidad de abrir la web primero.
* **ADR-04:** Se automatizó la descarga del archivo `.xlsx` al momento de hacer clic en finalizar clase.
* **ADR-05:** **Carga Masiva de Alumnos:** El profesor puede pegar el padrón de alumnos de la escuela (Matrícula, Nombre) para pre-poblar los grupos 1 al 10 en la base de datos local.
* **ADR-06:** **Historial Permanente de Clases:** Módulo de consulta de clases anteriores para volver a descargar reportes de Excel de fechas pasadas.
* **ADR-07:** **Feedback Auditivo y Visual:** Implementación de campanada agradable con Web Audio API (587Hz -> 880Hz) + confeti animado al registrarse.
* **ADR-08:** **Modo Proyector Alto Brillo:** Botón de alternancia a fondo blanco de alto contraste para aulas con mucha luz solar.
* **ADR-09:** **Fuga de la llave HMAC (corregida):** `GET /api/sessions` devolvia la fila completa con `SELECT s.*`, incluyendo `secret_key`. Verificado en vivo: con esa llave se reconstruye el token vigente y se registra asistencia sin ver el proyector (respondia `201`). Todas las respuestas pasan ahora por `sinLlave()`.
* **ADR-10:** **Sala de WebSocket autenticada:** `join_session` no pedia nada, y la sala transporta los tokens del QR. Un alumno podia engancharse desde su casa y cosechar codigos validos cada 8 segundos. Ahora exige el PIN y responde `join_denied`.
* **ADR-11:** **PIN de profesor:** 12 rutas protegidas con `x-teacher-pin`, comparado en tiempo constante. La descarga del Excel lo acepta por `?pin=` porque `window.open` no manda encabezados. Se genera solo en el primer arranque y queda en `server/.env`.
* **ADR-12:** **Huella de dispositivo real:** era `userAgent` recortado mas el ancho de pantalla, identica en dos telefonos del mismo modelo. Se cambio por un UUID por navegador. Un dispositivo solo registra una matricula por sesion; el segundo intento devuelve `403` y emite `device_blocked` al panel del profesor.
* **ADR-13:** **Reporte acumulado del semestre:** `GET /api/reports/attendance` cruza todas las sesiones de un grupo y da asistencias, retardos, faltas y porcentaje por alumno, ordenado de peor a mejor, con exportacion a `.xlsx`. El retardo cuenta para el porcentaje pero se reporta aparte.
* **ADR-14:** **Camara y contexto seguro:** el escaner integrado (`html5-qrcode`) usa `getUserMedia`, que Chrome y Safari solo permiten en HTTPS o `localhost`. Por `http://192.168.x.x:5173` no funciona en movil. El flujo de camara nativa del ADR-03 no se ve afectado.
* **ADR-15:** **Pruebas:** 65 pruebas con `node:test`, sin dependencias nuevas salvo `socket.io-client` como devDependency. `db.js` respeta `ATTENDANCE_DB_PATH` para que corran contra una base temporal.
* **ADR-16:** **Regresion del ADR-11 (corregida):** la vista del alumno llamaba `GET /api/students` para autocompletar su nombre, y esa ruta quedo detras del PIN, asi que devolvia `401` y fallaba en silencio. Se cambio a `GET /api/students/:matricula`, que es publica. De paso el celular del alumno ya no descarga el padron completo del grupo.
* **ADR-17:** **Un proceso, un puerto:** el profesor levantaba dos cosas (API en 3001, Vite en 5173) y el QR apuntaba al 5173. Ahora Express sirve `client/dist` despues de `/api`, con fallback al `index.html` para las rutas del cliente, y `network-info` devuelve el puerto real del socket en vez del 5173 escrito en duro. `iniciar.bat` llama a `scripts/arrancar.js`, que instala lo que falte, recompila solo si alguna fuente es mas nueva que el ultimo build (`necesitaCompilar`), arranca el servidor y abre el navegador. Un solo puerto que abrir en el firewall.
* **ADR-18:** **CSV escrito en vivo:** cada asistencia se anexa al instante a `registros/AAAA-MM-DD_Grupo-N_Materia.csv`, con BOM UTF-8 para que Excel respete los acentos y comillas segun el formato. Es un espejo, no la fuente de verdad: si la escritura falla se registra el error y la asistencia igual queda en SQLite. Solo anexa, nunca reescribe; una baja se guarda como una linea `BAJA` mas. La carpeta esta en `.gitignore` porque lleva nombres y matriculas reales.
* **ADR-19:** **La credencial la elige el profesor:** se elimino la autogeneracion del PIN en `server/.env`. En el primer arranque el panel pide crearla y el profesor escoge entre PIN de 6 digitos o contrasena de 8 o mas. Se guarda hasheada con scrypt y sal en `server/data/credencial.json`. El alta (`POST /api/auth/configurar`) solo se acepta desde `localhost`: sin eso, en el salon ganaria quien abriera la URL primero y el profesor se quedaria fuera de su propia clase. `TEACHER_PIN` del entorno sigue mandando, como valvula de escape para desplegar sin disco.
* **ADR-20:** **Excel con formato y adios a SheetJS:** la version gratuita de `xlsx` ignora los estilos de celda, asi que la exportacion paso a `exceljs`: titulo de la clase, encabezados en negrita sobre fondo, anchos a la medida, fila congelada, autofiltro, el estado en color y el conteo al pie. De paso `xlsx` salio de las dependencias del servidor y del cliente (donde ni se usaba): arrastraba una vulnerabilidad **alta sin parche disponible** (prototype pollution y ReDoS).
* **ADR-21:** **Dos bugs que destapo la verificacion:**
  1. **Horas corridas.** SQLite guarda `CURRENT_TIMESTAMP` en UTC y sin marca de zona; `new Date()` interpretaba esa cadena como hora local, asi que el Excel y el panel mostraban el registro con 6 horas de diferencia respecto al CSV. La columna que decide un retardo estaba mal. Se normaliza a UTC explicito en `src/horas.js` (servidor) y `services/horas.js` (cliente).
  2. **Pruebas que se caian solas.** `node --test` usa el stdout de cada proceso hijo como canal de protocolo; los `console.log` de `sockets.js` competian con el y lo corrompian bajo carga ("Unable to deserialize cloned data"): 4 fallos de cada 15 corridas. `src/registro.js` detecta `NODE_TEST_CONTEXT` y se calla solo dentro del runner. Verificado: 0 fallos en 20 corridas.
* **ADR-22:** **`server/.env` por ruta absoluta:** `dotenv/config` lo buscaba en el directorio desde el que se lanzo el proceso, y el arranque de un boton lanza el servidor desde la raiz. Segun como se arrancara, el archivo se leia o no. `src/entorno.js` lo carga por ruta absoluta y se importa antes que nada.
* **ADR-23:** **El QR no cargaba (corregido):** al pasar del PIN autogenerado a la credencial elegida por el profesor se actualizo `exigirProfesor` en la API, pero el guardia de `join_session` en `sockets.js` siguio comprobando `TEACHER_PIN`. Como esa variable ya no existe, la sala del WebSocket rechazaba al propio profesor con `join_denied`, y como el token del QR viaja por esa sala, el panel se quedaba en "Cargando QR..." indefinidamente. Las pruebas de socket no lo vieron porque definian `TEACHER_PIN` en su `beforeEach`: cubrian el unico camino que ya no se usa. La correccion no es parchear el socket, sino que exista **un solo lugar** que decida quien es el profesor: `src/autenticacion.js`, que usan la API y los sockets. Cubierto con pruebas de socket contra credencial real, sin `TEACHER_PIN`.
* **ADR-24:** **La IP de la LAN se decide en un solo lugar:** esa IP viaja dentro del QR, y estaba escrita dos veces — en `scripts/arrancar.js` y en `routes/api.js` — con reglas distintas y con `192.168.100.4` como respaldo en duro. Si se elegia la de un adaptador virtual, el telefono del alumno abria una direccion que no existe y se quedaba cargando sin dar error. Ahora vive en `src/redLocal.js`, que ademas recibe la tabla de interfaces como parametro: asi se prueba el comportamiento de macOS desde Windows y al contrario, que era justo lo que no se podia verificar. Sin candidatas devuelve `localhost`, no una IP inventada. Es la misma leccion del ADR-23.
* **ADR-25:** **macOS y fallo de instalacion legible:** `iniciar.command` da el doble clic en Mac que `iniciar.bat` da en Windows, y `.gitattributes` lo marca `eol=lf` porque con saltos de linea de Windows macOS lo rechaza. `better-sqlite3` sube a `^12.11.1`, que es la primera con binarios para Node 22 y 24. Cuando aun asi falla la instalacion, el error es un muro de node-gyp ilegible para quien solo queria pasar lista: `src/consejoDeInstalacion.js` lo traduce a dos caminos concretos segun la plataforma, y `arrancar.js` aborta ahi en vez de seguir hacia un error peor mas adelante.
* **ADR-26:** **La red del campus aisla clientes; el transporte pasa a un tunel:** en `.:PC Puma FI:.` la maquina recibe una IP `10.x` con mascara `/8`, asi que cree que todo `10.x.x.x` esta en el mismo segmento y busca al telefono por ARP en vez de pasar por el gateway. El punto de acceso descarta ese ARP: sin respuesta no hay ruta y el navegador del alumno muestra `ERR_ADDRESS_UNREACHABLE`. **No es el firewall**, que produciria `ERR_CONNECTION_TIMED_OUT`; el paquete nunca llega. Verificado en vivo: el servidor escucha en `0.0.0.0:3001` y responde por las tres direcciones desde la propia maquina. Como afecta a los treinta alumnos y no solo a un telefono de prueba, el transporte pasa a un tunel publico de `cloudflared`, que entra por `npm install` en las tres plataformas. La LAN no se elimina: queda como respaldo para redes sin aislamiento y para cuando no hay internet. De regalo, el HTTPS del tunel resuelve el ADR-14: el escaner integrado por fin tiene contexto seguro.
* **ADR-27:** **Cerca por IP publica:** la LAN funcionaba como cerca geografica — para registrarte tenias que estar en el campus. Con transporte por internet esa cerca desaparece y una foto del QR por WhatsApp alcanza dentro de los 8 segundos de vida del token. Cada sesion guarda la IP publica desde la que se dio la clase y solo se acepta a quien salga por ella. Decision consciente de Aldo con su costo sobre la mesa: **los alumnos con datos moviles seran rechazados**, y la salida es el pase manual, que ya existia. Dos detalles que la harian decorativa si se hicieran mal: `CF-Connecting-IP` solo se respeta cuando la conexion entra por loopback, porque el tunel corre en la misma maquina y desde cualquier otro origen ese encabezado lo escribe quien quiera; y las IPv6 se comparan por prefijo `/64`, porque cada dispositivo tiene la suya y comparandolas enteras la cerca rechazaria a todos. Si no se puede averiguar la IP, la sesion queda **sin cerca** y el panel lo dice: bloquear a un grupo entero por un problema de red seria peor que un colado. Limite conocido: cerca el campus, no el salon.
* **ADR-28:** **La cerca solo existe si hay tunel (correccion del ADR-27):** la primera version guardaba la IP de referencia siempre que se pudiera averiguar, sin mirar si el tunel habia abierto. Cuando el tunel falla pero hay internet, la sesion quedaba cercada contra una IP publica mientras los alumnos entraban por la LAN con direcciones privadas: **403 para el grupo entero**, justo lo que el ADR-27 declaro inaceptable, entrando por la puerta de atras. Ahora la referencia solo se busca si hay `URL_PUBLICA`. En la misma revision: la validacion de la respuesta del servicio de IP aceptaba cualquier texto con dos puntos como IPv6, asi que un `Error: rate limit exceeded` se guardaba como referencia con la que nadie coincide — mismo efecto, grupo entero rechazado. Y la IP se consulta **una vez** y se recuerda: antes cada clase empezaba con hasta 5 segundos de espera frente al grupo. Un fallo no se recuerda, para que la clase siguiente reintente.
* **ADR-29:** **El binario del tunel se resuelve por ruta absoluta:** `abrirTunel` lanzaba el comando suelto `cloudflared`, confiando en el PATH. Pero `iniciar.bat` e `iniciar.command` ejecutan `node scripts/arrancar.js` **directo**, sin pasar por npm, asi que `node_modules/.bin` no esta en el PATH: `spawn` respondia `ENOENT` y el tunel no abria **por el unico camino que usa el profesor**. Las pruebas no lo vieron porque inyectan el comando, que es justo lo que las hacia portables. Verificado en vivo: por `npm run` habria funcionado y por doble clic no. Ahora la ruta sale del paquete (`bin` de `cloudflared`), y `asegurarBinario()` lo baja si falta, que es lo que pasa en un clon recien hecho. Tercera vez que muerde el mismo patron: lo que la prueba sustituye es exactamente lo que nadie verifica.
