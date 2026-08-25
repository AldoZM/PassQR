import './entorno.js';
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import db from './db.js';
import { createApiRouter } from './routes/api.js';
import { registrarSockets, iniciarEmisorDeTokens } from './sockets.js';
import { montarClienteEstatico } from './clienteEstatico.js';
import { credencial } from './credencial.js';
import { origenesPermitidos } from './corsOrigenes.js';

export { origenesPermitidos };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 3001;

// Middlewares
app.use(cors({
  origin: origenesPermitidos(),
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'PUT']
}));
app.use(express.json());

// Setup Socket.IO
const io = new Server(server, {
  cors: {
    origin: origenesPermitidos(),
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

// El cliente compilado se sirve aqui mismo, DESPUES de la API: un solo
// proceso, un solo puerto y una sola URL que abrir en el salon.
const cliente = montarClienteEstatico(app, {
  rutaDist: path.join(__dirname, '..', '..', 'client', 'dist')
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 Servidor de Asistencias iniciado con éxito en http://localhost:${PORT}`);
  console.log(`📡 WebSocket listo para conexiones en tiempo real.`);

  if (cliente.compilado) {
    console.log(`\n💻 Panel del profesor: http://localhost:${PORT}`);
  } else {
    console.log(`\n⚠️  El cliente no esta compilado. Ejecuta: npm run build`);
  }
  if (process.env.TEACHER_PIN) {
    console.log(`\n\u{1F511} Credencial: TEACHER_PIN del entorno.`);
  } else if (credencial.estaConfigurada()) {
    console.log(`\n\u{1F511} Credencial de profesor configurada (${credencial.tipo()}).`);
    console.log('   Si la olvidaste, ejecuta: npm run reset-credencial');
  } else {
    console.log(`\n\u{1F195} Primer arranque: abre http://localhost:${PORT} y crea tu PIN o contrasena.`);
    console.log('   Hasta entonces el panel del profesor no opera.');
  }
});
