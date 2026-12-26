import app, { ensureDbConnected } from '../backend/index.js';

export default async function handler(req, res) {
  try {
    await ensureDbConnected();
  } catch (err) {
    console.error('[Vercel API] MongoDB connection failed:', err?.message || err);
    return res.status(503).json({
      ok: false,
      error: 'Database unavailable',
      details: err?.message || 'Failed to connect to MongoDB Atlas',
    });
  }

  return app(req, res);
}
