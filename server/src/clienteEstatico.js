import express from 'express';
import fs from 'fs';
import path from 'path';

/**
 * Sirve el cliente de React ya compilado desde el mismo proceso y el mismo
 * puerto que la API.
 *
 * Asi el profesor arranca una sola cosa, hay un solo puerto que abrir en el
 * firewall del salon, y el QR apunta a esa misma direccion. Vite en 5173
 * sigue existiendo, pero solo para desarrollo.
 *
 * Se monta DESPUES del router de /api: lo que empieza por /api nunca se
 * atiende aqui.
 */
export function montarClienteEstatico(app, { rutaDist }) {
  const index = path.join(rutaDist, 'index.html');

  if (!fs.existsSync(index)) {
    app.use((req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res
        .status(503)
        .type('text/plain')
        .send(
          'El cliente no esta compilado.\n\n' +
          'Compilalo con:  npm run build\n' +
          `Se buscaba:     ${index}\n`
        );
    });
    return { compilado: false, rutaDist };
  }

  app.use(express.static(rutaDist));

  // Cualquier ruta del cliente devuelve el index.html: el enlace del QR trae
  // el token en la query y es React quien lo interpreta.
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(index));

  return { compilado: true, rutaDist };
}
