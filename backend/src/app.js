import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { fileURLToPath } from 'node:url';
import authRouter from './routes/auth.routes.js';
import adminRouter from './routes/admin.routes.js';
import bookRouter from './routes/book.routes.js';
import categoryRouter from './routes/category.routes.js';
import favouritesRouter from './routes/favourites.routes.js';
import healthRouter from './routes/health.routes.js';
import readingHistoryRouter from './routes/reading-history.routes.js';
import readingProgressRouter from './routes/reading-progress.routes.js';
import usersRouter from './routes/users.routes.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { apiRateLimiter } from './middleware/rate-limit.middleware.js';

function configuredOrigins(value) {
  const origins = (value ?? 'http://localhost:5173').split(',').map((entry) => entry.trim()).filter(Boolean);
  for (const origin of origins) {
    let parsed;
    try { parsed = new URL(origin); } catch { throw new Error('CLIENT_ORIGIN must contain valid origins'); }
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin || origin === '*') {
      throw new Error('CLIENT_ORIGIN entries must be exact http(s) origins without paths or wildcards');
    }
  }
  return origins;
}

const app = express();
const allowedOrigins = configuredOrigins(process.env.CLIENT_ORIGIN);

app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: { imgSrc: ["'self'", 'data:', 'blob:', 'https:'] },
  },
}));
// The API authenticates with bearer tokens; browser cookies are not used.
app.use(cors({ origin: allowedOrigins, exposedHeaders: ['Accept-Ranges', 'Content-Range', 'Content-Length'] }));
app.use(express.json({ limit: '1mb' }));
app.use('/api', apiRateLimiter);

app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
app.use('/api/books', bookRouter);
app.use('/api/categories', categoryRouter);
app.use('/api/favourites', favouritesRouter);
app.use('/api/reading-history', readingHistoryRouter);
app.use('/api/reading-progress', readingProgressRouter);
app.use('/api/users', usersRouter);
app.use('/api', notFoundHandler);

if (process.env.SERVE_FRONTEND === 'true') {
  const frontend = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));
  app.use('/assets', express.static(`${frontend}assets`, { immutable: true, maxAge: '1y' }), notFoundHandler);
  app.use(express.static(frontend, { index: false }));
  app.get('/{*path}', (request, response, next) => {
    if (!request.accepts('html') || request.path.split('/').some((segment) => segment.startsWith('.'))) return next();
    response.set('Cache-Control', 'no-cache');
    response.sendFile('index.html', { root: frontend });
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
