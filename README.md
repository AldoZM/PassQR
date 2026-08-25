# 🎓 PassQR - Sistema de Asistencia con QR Dinámico y Anti-Fraude

Sistema moderno, rápido y seguro para pase de lista en clases universitarias y escolares. Sustituye formularios estáticos como Google Forms mediante un **código QR dinámico** proyectado en pantalla y escaneo en tiempo real desde teléfonos móviles.

---

## 🌟 Características Principales

### 👨‍🏫 Vista del Profesor (Proyector & Panel de Control)
- **Código QR Dinámico:** Se proyecta en la pantalla del salón y rota automáticamente cada 8 segundos con tokens criptográficos basados en tiempo (TOTP).
- **Prevención Anti-Fraude:** Imposibilita el envío de capturas por WhatsApp (para cuando se envía la imagen, el código ya expiró).
- **Métricas y Lista en Vivo:** Alumnos registrados aparecen en pantalla en tiempo real mediante WebSockets (`Socket.IO`).
- **Control de Faltas:** Pestaña con la lista de alumnos que aún no han hecho check-in.
- **Pase de Asistencia Manual:** Modal de respaldo si a un alumno se le apagó el celular.
- **Exportación a Excel en 1 Clic (`.xlsx`):** Hoja con formato: título de la clase, encabezados en negrita sobre fondo de color, columnas a la medida, filtro y encabezado congelado, el estado en color (verde presente, ámbar retardo, rojo falta) y el conteo al pie.
- **Registro CSV en vivo:** Cada asistencia se escribe al instante en `registros/AAAA-MM-DD_Grupo-N_Materia.csv`. Si nunca descargas el Excel, si se cierra la ventana o si se apaga la laptop, el registro ya está en disco.
- **Reporte del Semestre por Alumno:** Acumulado de todas las clases de un grupo con asistencias, retardos, faltas y porcentaje, ordenado de peor a mejor y exportable a `.xlsx`. El retardo cuenta para el porcentaje pero se reporta aparte.
- **Modo Pantalla Completa:** Optimizado con alto contraste para proyector de aula.

### 📱 Vista del Alumno (Móvil / Web)
- **Cero descargas:** Funciona directamente desde el navegador del celular (Chrome / Safari / Firefox).
- **Identificación por Matrícula:** El alumno ingresa su matrícula una sola vez (se guarda en su dispositivo).
- **Escáner Integrado:** Apertura y enfoque instantáneo de la cámara para escanear el QR proyectado.
- **Feedback Inmediato:** Confirmación visual y animación de confeti con la hora registrada.

---

## 🛠️ Arquitectura Técnica

- **Frontend:** React 19 + Vite + Tailwind CSS 4 + Lucide Icons + `qrcode.react` + `html5-qrcode` + `canvas-confetti`.
- **Backend:** Node.js + Express + `Socket.io` + `better-sqlite3` (SQLite embebido).
- **Exportación:** `exceljs` para los reportes con formato, y un CSV plano escrito en vivo.

---

## 🚀 Cómo Iniciar el Proyecto

### Un solo botón (lo normal para dar clase)
Doble clic en **`iniciar.bat`** (en Windows) o **`iniciar.command`** (en macOS). Eso solo:

1. Instala lo que falte, la primera vez.
2. Compila el cliente, pero solo si cambió algo desde el último build.
3. Abre un **túnel público seguro (HTTPS)** con `cloudflared` y levanta el servidor en el puerto `3001`.
4. Abre el navegador en el panel del profesor y muestra en pantalla la dirección que alcanzan los alumnos.

El QR proyectado lleva una URL pública (`https://...trycloudflare.com`) que cambia en cada arranque. Si no hay conexión a internet o el túnel no abre, el sistema continúa en modo LAN como respaldo.

### Para desarrollar
```bash
npm run dev
```
Levanta el servidor en `3001` y Vite en `5173` con recarga en caliente.

---

## 🔑 Credencial de Profesor

Las rutas del profesor (crear clase, pase manual, borrar registros, historial, padrón, reportes y descarga de Excel) exigen credencial. Sin ella, cualquier alumno conectado a la Wi-Fi del salón podría borrar asistencias o cosechar los códigos del QR.

- En el **primer arranque** el panel te pide crearla, y eliges de qué tipo: **PIN de 6 dígitos** (rápido de teclear frente al grupo) o **contraseña** de al menos 8 caracteres.
- Se guarda **hasheada con scrypt y sal** en `server/data/credencial.json`. El valor en claro no queda en ningún lado.
- El alta solo se acepta **desde la laptop del profesor** (`localhost`). Si no, en el salón ganaría quien abriera la URL primero.
- El panel la pide **una sola vez por navegador**.
- ¿La olvidaste? `npm run reset-credencial` la borra y creas otra. No toca clases, padrón ni asistencias.
- `TEACHER_PIN` en `server/.env` sigue funcionando como sobrescritura, para desplegar donde no haya disco donde guardar el archivo. Si está definido, manda sobre todo lo anterior.

---

## 📱 ¿Cómo funciona el pase de lista con los alumnos?

1. El profesor inicia la clase desde el panel.
2. El proyector muestra el código QR dinámico que contiene la URL pública del túnel (`https://...trycloudflare.com`).
3. El alumno escanea el QR con la **cámara nativa** de su celular o desde el navegador. Al transmitirse por HTTPS, el escáner integrado cuenta con contexto seguro.
4. **Cerca de red por IP pública**: el alumno debe salir a internet por la misma red (ej. Wi-Fi del campus) que la laptop del profesor. Si un alumno intenta registrarse desde otra red (como datos móviles), la cerca lo rechaza y notifica al panel del profesor para usar el **Pase Manual**.
5. ¡El registro aparece en tiempo real en la pantalla del profesor con confirmación visual!

---

## 🧪 Pruebas

```bash
npm test              # todo el servidor
npm --prefix client test   # módulos del cliente
```

65 pruebas con el runner nativo de Node (`node:test`), sin frameworks: rotación y validación de tokens HMAC, fuga de la llave, PIN de la API y del WebSocket, huella de dispositivo y reporte acumulado.

Las pruebas corren contra una base temporal: `db.js` respeta la variable `ATTENDANCE_DB_PATH`, así que nunca tocan `server/data/attendance.db`.

---

## 🗄️ Base de Datos y Alumnos de Ejemplo
El sistema inicializa automáticamente una base de datos local en `server/data/attendance.db` con alumnos pre-cargados (ejemplo: `315565432` - Aldo Zetina) y permite registrar nuevos alumnos automáticamente con solo escanear.
