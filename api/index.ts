import 'dotenv/config';
import type { IncomingMessage, ServerResponse } from 'http';
import { createApiApp } from '../server/apiApp.ts';

// Disable Vercel's default body parser so Express handles JSON parsing and size limits natively.
export const config = {
  api: {
    bodyParser: false,
  },
};

// Reuse a single Express app instance across warm serverless invocations.
const app = createApiApp();

function normalizeVercelApiUrl(rawUrl: string | undefined): string {
  const fallback = '/api/health';
  if (!rawUrl) return fallback;

  try {
    const parsed = new URL(rawUrl, 'http://localhost');
    const routeParam = parsed.searchParams.get('__route');
    if (routeParam) {
      parsed.searchParams.delete('__route');
      const normalizedPath = routeParam.startsWith('/api')
        ? routeParam
        : `/api${routeParam.startsWith('/') ? '' : '/'}${routeParam}`;
      const remainingQuery = parsed.searchParams.toString();
      return remainingQuery ? `${normalizedPath}?${remainingQuery}` : normalizedPath;
    }

    if (!parsed.pathname.startsWith('/api')) {
      const prefixed = `/api${parsed.pathname.startsWith('/') ? '' : '/'}${parsed.pathname}`;
      return `${prefixed}${parsed.search}`;
    }

    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return rawUrl.startsWith('/api') ? rawUrl : `/api${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  req.url = normalizeVercelApiUrl(req.url);
  (app as unknown as (request: IncomingMessage, response: ServerResponse) => void)(req, res);
}
