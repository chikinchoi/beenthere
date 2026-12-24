export interface Env {
  ASSETS: Fetcher;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      console.log(
        JSON.stringify({
          event: 'health_check',
          path: url.pathname,
          method: request.method,
          timestamp: new Date().toISOString(),
        }),
      );
      return jsonResponse({
        ok: true,
        app: 'RoamAtlas',
        runtime: 'cloudflare-workers-free',
        timestamp: new Date().toISOString(),
      });
    }

    if (url.pathname === '/api/meta') {
      return jsonResponse({
        app: 'RoamAtlas',
        version: '1.0.0',
        tier: 'Cloudflare Workers Free Tier',
        storageMode: 'local-indexeddb-plus-json-export',
        features: ['3d-flight-globe', '3d-seto-diorama', 'leaflet-map', 'expense-ledger', 'photo-vault'],
      });
    }

    if (url.pathname.startsWith('/api/')) {
      return jsonResponse({ error: 'Not found', path: url.pathname }, 404);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
