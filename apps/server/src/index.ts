import { createServer as createHttpServer } from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';

// apps/server/{src,dist}/index -> apps/web/dist
const WEB_DIST = fileURLToPath(new URL('../../web/dist', import.meta.url));

export function createServer() {
  const app = express();

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // TODO: mount API routes (src/api)

  app.use(express.static(WEB_DIST));
  // SPA fallback so client-side routes (/game, /admin, ...) resolve to index.html.
  app.get('*', (_req, res, next) => {
    res.sendFile(path.join(WEB_DIST, 'index.html'), (err) => {
      if (err) next();
    });
  });

  const httpServer = createHttpServer(app);
  const io = new SocketIOServer(httpServer);
  // TODO: register socket handlers (src/sockets)

  return { app, httpServer, io };
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const port = Number(process.env.PORT ?? 3000);
  const { httpServer } = createServer();
  httpServer.listen(port, () => {
    console.log(`server listening on http://localhost:${port}`);
  });
}
