import 'dotenv/config';
import app from './app.js';
import { access } from 'node:fs/promises';
import { connectDatabase } from './config/database.js';
import { validateAuthConfiguration } from './config/auth-tokens.js';

const port = Number(process.env.PORT ?? 5000);

async function startServer() {
  try {
    validateAuthConfiguration();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }
  if (process.env.SERVE_FRONTEND === 'true') {
    try {
      await access(new URL('../../frontend/dist/index.html', import.meta.url));
    } catch {
      console.error('Frontend build missing. Run npm run build in frontend before starting the server.');
      process.exitCode = 1;
      return;
    }
  }

  try {
    await connectDatabase();
    console.info('MongoDB connected');
  } catch (error) {
    console.error('MongoDB connection failed', { name: error.name, code: error.code });
    process.exitCode = 1;
    return;
  }

  app.listen(port, () => {
    console.info(`Online E-Book API listening on port ${port}`);
  });
}

startServer();
