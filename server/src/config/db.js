import mongoose from 'mongoose';
import { config } from './env.js';
import { logger } from '../utils/logger.js';

let memoryServer = null;

/**
 * Connects to MongoDB. With USE_IN_MEMORY_DB=true an ephemeral mongod is started
 * (handy for demos / reviewers without a local MongoDB install).
 */
export async function connectDB(uri = config.db.uri) {
  let target = uri;

  if (config.db.inMemory && !uri) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    target = memoryServer.getUri('supportiq');
    logger.warn('Using in-memory MongoDB - data is lost on restart');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(target, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 10_000,
    autoIndex: !config.isProd, // in production, indexes are built via `syncIndexes` on boot below
  });

  if (config.isProd) {
    await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  }

  logger.info(`MongoDB connected (${mongoose.connection.name})`);
  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
