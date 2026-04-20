// ENTRY POINT — This is what `npm start` and `npm run dev` execute.
//
// WHY GRACEFUL SHUTDOWN: In production, when you deploy a new version,
// the process receives SIGTERM. Instead of killing open connections
// immediately, we:
//   1. Stop accepting new connections
//   2. Let in-flight requests finish
//   3. Close the database connection
//   4. Then exit
//
// Without this, users get connection reset errors during deployments.

const http = require('node:http');
const { WebSocketServer } = require('ws');
const app = require('./app');
const config = require('./config');
const prisma = require('./prisma');
const bus = require('./events/bus');   // from day 04
const { verifyToken } = require('./utils/jwt');


const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

bus.on('user.registered', (u) => {
  console.log(`[event] user.registered: ${u.email} (${u.id})`);
});

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const token = url.searchParams.get('token');
  try {
    const { userId } = verifyToken(token);
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.userId = userId;
      wss.emit('connection', ws, req);
    });
  } catch {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
  }
});

bus.on('task.created', (task) => {
  for (const client of wss.clients) {
    if (client.userId === task.userId && client.readyState === 1) {
      client.send(JSON.stringify({ type: 'task.created', task }));
    }
  }
});

server.listen(config.PORT, () => {
  console.log(`
  ╔══════════════════════════════════════════╗
  ║  Server running on port ${config.PORT}            ║
  ║  Environment: ${config.NODE_ENV.padEnd(25)}║
  ║  http://localhost:${config.PORT}                  ║
  ╚══════════════════════════════════════════╝
  `);
});

// --- GRACEFUL SHUTDOWN ---
// Process signals:
//   SIGTERM — sent by process managers (Docker, Kubernetes, Heroku)
//   SIGINT  — sent when you press Ctrl+C

async function shutdown(signal) {
  console.log(`\n${signal} received. Shutting down gracefully...`);

  // Stop accepting new connections, but let existing ones finish
  server.close(async () => {
    console.log('HTTP server closed.');

    // Disconnect from the database
    await prisma.$disconnect();
    console.log('Database connection closed.');

    process.exit(0);
  });

  // Force shutdown after 10 seconds if graceful shutdown takes too long
  setTimeout(() => {
    console.error('Forced shutdown — not all connections closed in time.');
    process.exit(1);
  }, 10_000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// --- UNHANDLED ERRORS ---
// These catch bugs that slip through all error handling.
// In production, these should alert your monitoring system (Sentry, Datadog, etc).
//
// IMPORTANT: unhandledRejection means an async function threw and nobody
// caught it. This is a bug — fix it, don't just log it.

process.on('unhandledRejection', (reason) => {
  console.error('UNHANDLED REJECTION:', reason);
  // In production, you might want to crash and let the process manager restart:
  // process.exit(1);
});

process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION:', err);
  // Always exit on uncaught exceptions — the process is in an unknown state
  process.exit(1);
});
