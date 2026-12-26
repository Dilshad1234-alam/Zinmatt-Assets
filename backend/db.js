import mongoose from 'mongoose';

const globalCache = globalThis.__assetdeskMongooseCache || {
  conn: null,
  promise: null,
};
globalThis.__assetdeskMongooseCache = globalCache;

export async function connectDB() {
  // Reuse active connection across warm serverless invocations
  if (globalCache.conn && mongoose.connection.readyState === 1) {
    return globalCache.conn;
  }

  // Reset stale cache if socket disconnected or failed previously
  if (
    mongoose.connection.readyState !== 1 &&
    mongoose.connection.readyState !== 2
  ) {
    globalCache.conn = null;
    globalCache.promise = null;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(
      'Missing MONGODB_URI environment variable. Configure MONGODB_URI in backend/.env (local) or Vercel Environment Variables (production).'
    );
  }

  if (!globalCache.promise) {
    globalCache.promise = mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 10000,
        bufferCommands: false,
      })
      .then((mongooseInstance) => {
        console.log(
          `[MongoDB] Connected to database "${mongooseInstance.connection.name}"`
        );
        return mongooseInstance.connection;
      })
      .catch((err) => {
        globalCache.promise = null;
        globalCache.conn = null;
        throw err;
      });
  }

  globalCache.conn = await globalCache.promise;
  return globalCache.conn;
}

export const ensureDbConnected = connectDB;

/**
 * Executes a callback inside a MongoDB multi-document transaction (supported on Atlas replica sets).
 * Falls back cleanly to non-transactional execution on local standalone MongoDB instances.
 */
export async function runAtomic(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (err) {
    const isStandaloneTxError =
      err?.code === 20 ||
      /Transaction numbers are only allowed on a replica set/i.test(
        err?.message || ''
      );
    if (isStandaloneTxError) {
      return work(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}
