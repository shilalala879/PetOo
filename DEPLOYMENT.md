# PetOo Production Deployment Guide

## 1. Prerequisites
- Node.js 20+ (tested on Node 22)
- Supabase project (PostgreSQL database + private `pet-media` Storage bucket)
- Firebase project (Authentication enabled: Email/Password and Google provider)
- Google Gemini API key (`GEMINI_API_KEY`)

## 2. Environment Variables
Copy `.env.example` to `.env` (or configure secrets in your hosting provider):
- **Core Runtime**: `NODE_ENV=production`, `PORT=3000`
- **Database**: `SQL_HOST`, `SQL_PORT`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_SSL=true` (or `DATABASE_URL`)
- **Storage**: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MEDIA_SIGNING_SECRET` (>= 32 random chars)
- **AI & Admin**: `GEMINI_API_KEY`, `ADMIN_EMAIL` (comma-separated admin email(s))
- **CORS (optional)**: `ALLOWED_ORIGINS` (comma-separated HTTPS origins in production)
- **Firebase Client Config**: Managed via `firebase-applet-config.json` (remember to add your deployed hostname to Firebase Console → Authentication → Settings → Authorized domains).

## 3. Database Migrations (Non-Destructive)
Apply the SQL migrations in `supabase/migrations/` in order (`001` through `007`):
1. `001_phase1_core_tables.sql`
2. `002_phase2_pet_management.sql`
3. `003_phase3_smart_care_planner.sql`
4. `004_phase5_ai_assistant.sql`
5. `005_phase6_veterinarian_portal.sql`
6. `006_phase7_pet_business_marketplace.sql`
7. `007_phase8_admin_security_platform.sql`

The server also runs additive schema verification (`ensureDatabaseSchema()`) and private bucket verification (`ensureSupabaseBucket()`) at startup.

## 4. Build, Test & Start Commands
```bash
npm install
npm run lint     # TypeScript typecheck (tsc --noEmit)
npm test         # Automated unit + DB + API integration test suite
npm run build    # Builds Vite production bundle to dist/
npm start        # Starts Express server on PORT serving API + dist/
```

## 5. Health Checks & Hosting Notes
- **Health Endpoint**: `GET /api/health` returns `{ ok: true, phase: 8, database: {...}, storage: {...} }`.
- **Single-Service Deployment (Recommended — Cloud Run, Render, Railway)**:
  Run `npm run build` during build and `npm start` (`tsx server.ts`) as the runtime command on port `3000`. Express serves both `/api/*` and the built Vite `dist/` SPA.
- **Split Hosting (Vercel frontend + Node backend)**:
  Set `ALLOWED_ORIGINS` on the backend to your Vercel domain and proxy `/api/*` requests to the backend URL.
