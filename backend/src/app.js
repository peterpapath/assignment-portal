import express from 'express';
import cors from 'cors';
import { getConfig } from './config.js';
import { initDatabase } from './db.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createUploadMiddleware } from './middleware/upload.js';
import { createAuthRouter } from './routes/auth.js';
import { createAssignmentsRouter } from './routes/assignments.js';
import { createSubmissionsRouter } from './routes/submissions.js';
import { createForumsRouter } from './routes/forums.js';

export function createApp(overrides = {}) {
  const config = { ...getConfig(), ...overrides };
  const db = initDatabase(config.dbPath);
  const { authenticateToken, requireRole } = createAuthMiddleware(config.jwtSecret, db);
  const upload = createUploadMiddleware(config.uploadDir);

  const app = express();
  app.use(
    cors({
      origin: ['http://localhost:5173', 'http://localhost:5174'],
      credentials: true,
    }),
  );
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter({ db, config, authenticateToken }));
  app.use('/api/assignments', createAssignmentsRouter({ db, config, authenticateToken, requireRole }));
  app.use('/api/submissions', createSubmissionsRouter({ db, config, authenticateToken, requireRole, upload }));
  app.use('/api/forums', createForumsRouter({ db, authenticateToken }));

  app.use((err, _req, res, _next) => {
    if (err?.message) {
      return res.status(400).json({ error: err.message });
    }
    return res.status(500).json({ error: 'Internal server error.' });
  });

  return { app, db, config };
}
