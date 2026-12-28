import mongoose from 'mongoose';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { env } from './env';
import { logger } from '../utils/logger';

let memoryServer: MongoMemoryServer | null = null;

export async function connectDB(): Promise<void> {
  mongoose.set('strictQuery', true);

  // Dev/test convenience: lazy-load mongodb-memory-server ONLY when USE_MEMORY_DB=true
  // so production builds (npm ci --omit=dev) never try to require a devDependency.
  if (env.USE_MEMORY_DB) {
    const { MongoMemoryServer: MemServer } = await import('mongodb-memory-server');
    memoryServer = await MemServer.create();
    await mongoose.connect(memoryServer.getUri('repoverse'));
  } else {
    await mongoose.connect(env.MONGODB_URI);
  }

  logger.info(`✅ MongoDB connected: ${mongoose.connection.name}`);
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  logger.info('MongoDB disconnected');
}
