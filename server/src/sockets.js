import { generateSessionToken } from './tokenManager.js';
import { verificador } from './autenticacion.js';
import { registro } from './registro.js';

/**
 * Conecta los eventos de WebSocket.
 *
 * La sala de una sesion transporta los tokens que el proyector convierte en
 * QR. Solo el profesor puede entrar: si no, cualquiera recibiria los codigos
 * vigentes desde su casa y el anti-fraude no serviria de nada.
 */
export function registrarSockets(io, db) {
  io.on('connection', (socket) => {
    registro.info(`🔌 Cliente conectado: ${socket.id}`);

    socket.on('join_session', (sessionId, pin) => {
      if (!verificador.esValida(pin)) {
        registro.aviso(`🚫 Socket ${socket.id} intento unirse a ${sessionId} sin credencial valida`);
        socket.emit('join_denied', {
          sessionId,
          error: 'Se requiere la credencial de profesor para seguir esta clase.'
        });
        return;
      }

      socket.join(`session:${sessionId}`);
      registro.info(`📡 Socket ${socket.id} se unió a la sesión ${sessionId}`);

      // Manda de inmediato el token vigente, sin esperar al siguiente tick.
      const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId);
      if (session && session.is_active) {
        socket.emit('token_refresh', generateSessionToken(session.id, session.secret_key, session.rotation_interval));
      }
    });

    socket.on('leave_session', (sessionId) => {
      socket.leave(`session:${sessionId}`);
    });

    socket.on('disconnect', () => {
      registro.info(`❌ Cliente desconectado: ${socket.id}`);
    });
  });
}

/** Emite el token vigente de cada sesion activa, una vez por segundo. */
export function iniciarEmisorDeTokens(io, db, intervaloMs = 1000) {
  return setInterval(() => {
    try {
      const activas = db.prepare('SELECT * FROM sessions WHERE is_active = 1').all();

      for (const session of activas) {
        const tokenData = generateSessionToken(session.id, session.secret_key, session.rotation_interval);
        io.to(`session:${session.id}`).emit('token_refresh', tokenData);
      }
    } catch (err) {
      registro.error('Error in token broadcast tick:', err.message);
    }
  }, intervaloMs);
}
