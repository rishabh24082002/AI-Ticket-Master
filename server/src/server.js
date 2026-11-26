import http from 'node:http';
import { config } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp, corsOptions } from './app.js';
import { initSocket } from './socket/index.js';
import { aiStatus } from './services/ai/index.js';
import { drain } from './utils/backgroundTasks.js';
import { logger } from './utils/logger.js';

async function start() {
  await connectDB();

  if (config.db.seedOnStart || config.db.inMemory) {
    const { seedIfEmpty } = await import('./seed/seed.js');
    await seedIfEmpty();
  }

  const app = createApp();
  const server = http.createServer(app);
  const io = initSocket(server, corsOptions);

  server.listen(config.port, () => {
    const ai = aiStatus();
    logger.info(`SupportIQ API listening on http://localhost:${config.port} (${config.env})`);
    logger.info(`AI provider: ${ai.provider}${ai.model ? ` (${ai.model})` : ''}`);
  });

  // Graceful shutdown: stop accepting connections, let in-flight AI jobs finish, close DB.
  const shutdown = async (signal) => {
    logger.info(`${signal} received, shutting down...`);
    io.close();
    server.close();
    await drain();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

process.on('unhandledRejection', (err) => logger.error('Unhandled rejection:', err));

start().catch((err) => {
  logger.error('Failed to start server:', err);
  process.exit(1);
});
