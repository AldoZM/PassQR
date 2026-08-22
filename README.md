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
- **Exportación a Excel en 1 Clic (`.xlsx`):** Descarga una hoja de cálculo limpia con matrículas, nombres, hora exacta de registro y estatus (Puntual / Retardo / Falta).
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
- **Exportación:** `xlsx` (SheetJS) para reportes de asistencia en Excel.

---

## 🚀 Cómo Iniciar el Proyecto

### Opción 1: Con un solo comando (Terminal)
Desde la carpeta raíz `D:\Codigo Abierto\Sistema de asistencias`:
```bash
npm run dev
```

### Opción 2: Doble clic en Windows
Haz doble clic en el archivo `iniciar.bat`.

---

## 📱 ¿Cómo probarlo con un celular real en clase o en casa?

1. Conecta tu computadora y tu celular a la **misma red Wi-Fi**.
2. En tu computadora, averigua tu IP local (ejemplo: `192.168.1.50`).
3. En tu computadora (proyector), abre:
   ```
   http://localhost:5173
   ```
   y selecciona **Modo Profesor**.
4. En el celular del alumno, abre en el navegador:
   ```
   http://192.168.1.50:5173
   ```
   y selecciona **Modo Alumno**.
5. ¡Escanea el código del proyector desde el celular y verás cómo aparece en tiempo real en la pantalla del profesor!

---

## 🗄️ Base de Datos y Alumnos de Ejemplo
El sistema inicializa automáticamente una base de datos local en `server/data/attendance.db` con alumnos pre-cargados (ejemplo: `315565432` - Aldo Zetina) y permite registrar nuevos alumnos automáticamente con solo escanear.
