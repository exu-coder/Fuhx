import { createFileRoute } from '@tanstack/react-router';

async function handler(request: Request) {
  const key = process.env['INNGEST_SIGNING_KEY'];
  if (!key) return new Response('Inngest not configured', { status: 503 });
  const { inngestHandler } = await import('@/lib/inngest.server');
  // SDK verifies signatures on execution/sync; no private information is returned by discovery.
  return inngestHandler(key)(request);
}

export const Route = createFileRoute('/api/public/inngest')({
  staticData: { sitemap: false },
  server: { handlers: {
    GET: ({ request }) => handler(request),
    POST: ({ request }) => handler(request),
    PUT: ({ request }) => handler(request),
  } },
});