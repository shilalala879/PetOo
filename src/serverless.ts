// Vercel Serverless Function entry point (bundled to api/index.js via `npm run build:api`).
// Keeps app.listen() disabled and delegates all /api/* requests to the existing Express app.
import type { Request, Response } from 'express';

process.env['PETOO_DISABLE_SERVER_LISTEN'] = 'true';

// Dynamic import ensures PETOO_DISABLE_SERVER_LISTEN is set before server.ts evaluates.
const { app, ensureBackendReady } = await import('../server.ts');

// Guarantee JSON 404 responses for unmatched /api/* routes instead of falling through.
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found. This function serves PetOo API routes only.' });
});

export default async function handler(req: Request, res: Response) {
  const pathOnly = (req.url || '').split('?')[0];

  // Always let /api/health execute so it reports accurate database/storage diagnostics.
  if (pathOnly !== '/api/health') {
    try {
      await ensureBackendReady();
    } catch (err) {
      console.error('[PetOo Vercel Init Error]', err);
      res.status(503).json({
        error:
          'Backend service is unavailable. Verify DATABASE_URL (or SQL_*), SUPABASE_URL, and SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables.',
      });
      return;
    }
  }

  return app(req, res);
}
