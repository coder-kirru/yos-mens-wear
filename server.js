import { connectDatabase, getDatabaseStatus } from './config/db.js';
import { env } from './config/env.js';
import { createApp } from './app.js';

async function startServer() {
  const app = createApp();

  // Start listening immediately so pre-warming and health probes succeed without waiting for external DB timeouts
  app.listen(env.port, '0.0.0.0', () => {
    console.log(`YOS MENS WEAR Loyalty Server listening on http://0.0.0.0:${env.port}`);
  });

  try {
    await connectDatabase();
    const db = getDatabaseStatus();
    console.log(`YOS MENS WEAR Database ready (${db.mode})`);
  } catch (err) {
    console.error('Database initialization error:', err);
  }
}

startServer();
