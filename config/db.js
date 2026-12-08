import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { env } from './env.js';

let memoryServer = null;
let connectionMode = 'disconnected';
let fallbackNotice = '';
let connectPromise = null;

export async function connectDatabase(customUri = '') {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (connectPromise) {
    return connectPromise;
  }

  connectPromise = (async () => {
    mongoose.set('strictQuery', true);
    const uri = (customUri || env.mongodbUrl || '').trim();

    if (uri) {
      try {
        await mongoose.connect(uri, {
          autoIndex: true,
          serverSelectionTimeoutMS: 4500,
        });
        connectionMode = 'external';
        fallbackNotice = '';
        return mongoose.connection;
      } catch (err) {
        await mongoose.disconnect().catch(() => {});

        if (process.env.STRICT_MONGODB === 'true') {
          throw err;
        }

        fallbackNotice =
          'External MongoDB unreachable (check MongoDB Atlas IP Whitelist). Running with embedded MongoDB fallback.';
        console.warn(
          `[YOS MENS WEAR] ${fallbackNotice} Reason: ${err?.message || 'Connection failed'}`
        );
      }
    }

    memoryServer = await MongoMemoryServer.create();
    const memoryUri = memoryServer.getUri();
    await mongoose.connect(memoryUri, {
      autoIndex: true,
      serverSelectionTimeoutMS: 5000,
    });
    connectionMode = uri ? 'embedded_fallback' : 'embedded';

    return mongoose.connection;
  })().finally(() => {
    connectPromise = null;
  });

  return connectPromise;
}

export async function disconnectDatabase() {
  if (connectPromise) {
    await connectPromise.catch(() => {});
  }
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  connectionMode = 'disconnected';
}

export function isUsingMemoryServer() {
  return Boolean(memoryServer);
}

export function getDatabaseStatus() {
  return {
    mode: connectionMode,
    connected: mongoose.connection.readyState === 1,
    fallbackNotice,
  };
}
