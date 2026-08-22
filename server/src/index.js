import 'dotenv/config';
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import db from './db.js';
import { createApiRouter } from './routes/api.js';
import { asegurarPinProfesor } from './pinProfesor.js';
import { registrarSockets, iniciarEmisorDeTokens } from './sockets.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Se genera en el primer arranque y queda guardado en server/.env
const PIN_PROFESOR = asegurarPinProfesor();

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 3001;

// Middlewares
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'PUT']
}));
app.use(express.json());

// Setup Socket.IO
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Attach API routes
app.use('/api', createApiRouter(io));

// Eventos de WebSocket y emisor periodico de tokens (ver src/sockets.js)
registrarSockets(io, db);
iniciarEmisorDeTokens(io, db);

// Root health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 Servidor de Asistencias iniciado con éxito en http://localhost:${PORT}`);
  console.log(`📡 WebSocket listo para conexiones en tiempo real.`);
  console.log(`\n🔑 PIN de profesor: ${PIN_PROFESOR}`);
  console.log(`   El panel del profesor lo pide una sola vez por navegador.`);
  console.log(`   Para cambiarlo, edita TEACHER_PIN en server/.env y reinicia.\n`);
});
