// Vercel Node.js Serverless Function entry point (tracked in Git at /api/index.js
// so Vercel reliably discovers the /api function prior to buildCommand execution).
//
// During `npm run build` (`build:api`), esbuild compiles `server/vercelEntry.ts`
// into a self-contained ESM bundle at this path. Even if Vercel traces this file
// directly before `buildCommand`, the explicit package imports ensure `@vercel/nft`
// includes all runtime dependencies and Node.js 22.x executes `server/vercelEntry.ts`.
import 'express';
import '@supabase/supabase-js';
import 'resend';
import 'zod';
import app from '../server/vercelEntry.ts';

export default app;
