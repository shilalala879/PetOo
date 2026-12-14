# PetOo Security Verification & Walkthrough

# Security Summary

PetOo implements multi-layered backend and database security controls across authentication, role-based access control, media storage, administrative governance, and runtime configuration:

- **Authentication & Role Enforcement**:
  - Firebase Authentication handles identity (`firebase` on the client, `firebase-admin` on the Express server via Bearer ID tokens).
  - `requireAuth` resolves the persistent PostgreSQL `users` record (`req.dbUser`), enforces `emailVerified` and active session validity, and blocks `accountStatus === 'suspended'` (`HTTP 403`, code `ACCOUNT_SUSPENDED`) on every protected endpoint except `GET /api/auth/me` so the frontend lock screen can inform suspended users safely.
  - Hardcoded sole administrator email fallbacks were removed from backend middleware, PostgreSQL user helpers, and client Firestore helpers. Administrator bootstrap now requires `ADMIN_EMAIL` configuration or zero active administrators in the database (`/api/auth/bootstrap-admin`), and demoting or suspending the last active administrator is blocked with `HTTP 409`.

- **API Security, Headers, CORS & Rate Limiting**:
  - Added request correlation IDs (`X-Request-Id`), security response headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `X-DNS-Prefetch-Control`, CSP `frame-ancestors` without breaking AI Studio iframe embedding), origin-aware CORS (`ALLOWED_ORIGINS`), and route-group rate limiters (`authRateLimiter`, `publicWriteRateLimiter`, `adminMutationRateLimiter`, `generalApiRateLimiter`).
  - Added server-side `maintenanceModeMiddleware` (`HTTP 503`, code `MAINTENANCE_MODE`) blocking non-admin workspace traffic during maintenance windows while preserving `/api/health`, `/api/platform/public-config`, `/api/auth/me`, and `/api/admin/*`.
  - Sanitized public error responses (`sanitizePublicErrorMessage` + fallback Express error middleware) strip raw SQL errors and stack traces while logging full correlation details server-side.

- **Data, Storage & AI Isolation**:
  - Parameterized Drizzle ORM queries across PostgreSQL tables prevent SQL injection.
  - Supabase Storage `pet-media` bucket remains private with MIME magic-byte signature validation (`detectValidatedMimeType`), 8 MB upload limits, and HMAC-SHA256 signed media URLs (`MEDIA_SIGNING_SECRET`).
  - Gemini AI calls execute exclusively on the Express backend (`GEMINI_API_KEY` never shipped to browser bundles).
  - Audit records (`platform_audit_logs` and `user_account_history`) automatically redact sensitive keys (`password`, `secret`, `token`, `apiKey`, `privateKey`, `authorization`, `cookie`, `credential`).

## PoC Verification

All checks below were executed against real TypeScript / Express / Drizzle code in the repository:

1. **Automated Security & Functional Test Suite (`npm test`)**:
   - Verified `isConfiguredAdminEmail` parses `ADMIN_EMAIL` dynamically with zero hardcoded fallback emails.
   - Verified `sanitizeAuditMetadata` strips secrets/tokens from nested metadata before persisting `platform_audit_logs`.
   - Verified `detectValidatedMimeType` rejects spoofed file headers and enforces JPEG/PNG/WebP/PDF signatures.
   - Verified `signStoragePath` / `verifySignedMediaRequest` reject expired or tampered signatures.
   - Verified last-active-admin protection (`409 Conflict` when attempting to demote or suspend the final active administrator).
   - Verified suspended account blocking (`403 ACCOUNT_SUSPENDED` across protected routes while allowing `/api/auth/me`).
   - Verified role isolation (`pet_owner`, `veterinarian`, `business_owner` receive `403` on `/api/admin/*` routes, and unauthenticated requests receive `401`).
   - Verified maintenance mode middleware returns `503 MAINTENANCE_MODE` for non-admins while allowing admins and health/config routes.
   - Verified invalid UUID route parameters return clean `400` responses without database stack leaks.

2. **Dependency Audit & Residual Notes**:
   - `npm audit` / `bun audit` highlights an upstream `esbuild <=0.24.2` moderate advisory inside transitive `drizzle-kit` / `vite-node` CLI dev tooling while the direct `"esbuild": "^0.25.0"` dependency is installed; this dev-only CLI tooling does not run in the production server runtime.
   - Phases 1–3 client modules (`PetOwnerDashboard.tsx`, `PetFormView.tsx`, `CarePlannerSection.tsx`, `AccountSettingsPanel.tsx`) still retain a transitional Firestore bridge alongside PostgreSQL synchronization endpoints; existing data and UI paths were preserved intentionally per migration policy.
