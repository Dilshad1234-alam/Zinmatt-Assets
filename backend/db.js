import mongoose from 'mongoose';

let isConnected = false;

export async function connectDB() {
  if (isConnected && mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(
      'Missing MONGODB_URI environment variable. Copy .env.example to .env and configure your MongoDB Atlas URI.'
    );
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  isConnected = true;
  console.log(
    `[MongoDB] Connected to database "${mongoose.connection.name}"`
  );
  return mongoose.connection;
}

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
