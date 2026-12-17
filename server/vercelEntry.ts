import { createApiApp } from './apiApp.ts';

// Reuse a single Express application instance across warm Vercel serverless invocations.
// Do NOT call app.listen() here; Vercel invokes the exported Express handler directly
// and injects environment variables directly into process.env.
const app = createApiApp();

export default app;
