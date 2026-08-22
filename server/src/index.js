import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import db from './db.js';
import { createApiRouter } from './routes/api.js';
import { generateSessionToken } from './tokenManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

// Socket.io connection handling
const activeSessionSockets = new Map(); // sessionId -> Set of socket IDs

io.on('connection', (socket) => {
  console.log(`🔌 Cliente conectado: ${socket.id}`);

  // Teacher joins session room to receive live check-ins and tokens
  socket.on('join_session', (sessionId) => {
    socket.join(`session:${sessionId}`);
    console.log(`📡 Socket ${socket.id} se unió a la sesión ${sessionId}`);

    // Immediately send current token
    const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId);
    if (session && session.is_active) {
      const tokenData = generateSessionToken(session.id, session.secret_key, session.rotation_interval);
      socket.emit('token_refresh', tokenData);
    }
  });

  socket.on('leave_session', (sessionId) => {
    socket.leave(`session:${sessionId}`);
  });

  socket.on('disconnect', () => {
    console.log(`❌ Cliente desconectado: ${socket.id}`);
  });
});

// Periodic token broadcaster (runs every 1000ms)
// Sends remaining seconds and newly generated tokens to active session rooms
setInterval(() => {
  try {
    const activeSessions = db.prepare('SELECT * FROM sessions WHERE is_active = 1').all();
    
    for (const session of activeSessions) {
      const tokenData = generateSessionToken(session.id, session.secret_key, session.rotation_interval);
      io.to(`session:${session.id}`).emit('token_refresh', tokenData);
    }
  } catch (err) {
    console.error('Error in token broadcast tick:', err.message);
  }
}, 1000);

// Root health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 Servidor de Asistencias iniciado con éxito en http://localhost:${PORT}`);
  console.log(`📡 WebSocket listo para conexiones en tiempo real.\n`);
});
