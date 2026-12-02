import http from 'node:http';
import { createApp } from './app.js';
import { loadConfig } from './config.js';

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error(`Configuration error: ${err.message}`);
  process.exit(1);
}

const app = createApp(config);
const server = http.createServer(app);

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `Port ${config.port} is already in use. Stop the other process or start with another port, e.g. PORT=3001.`,
    );
  } else if (err.code === 'EACCES') {
    console.error(`No permission to listen on port ${config.port}. Try a port above 1024.`);
  } else {
    console.error('Server error:', err);
  }
  app.locals.store.close();
  process.exit(1);
});

server.listen(config.port, () => {
  console.log(`URL shortener listening on http://localhost:${config.port}`);
  console.log(`Short links use base URL ${config.baseUrl} · database: ${config.dbPath}`);
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n${signal} received, shutting down...`);

  server.close(() => {
    app.locals.store.close();
    console.log('Database closed. Bye!');
    process.exit(0);
  });
  server.closeIdleConnections();

  // Don't hang forever on open connections.
  setTimeout(() => {
    server.closeAllConnections();
  }, 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
