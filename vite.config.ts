import type { IncomingMessage, ServerResponse } from 'node:http';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const SERVER_ENV_KEYS = [
  'CLOUDFLARE_ACCOUNT_ID',
  'CLOUDFLARE_API_TOKEN',
  'CLOUDFLARE_IMAGE_MODEL',
  'CLOUDFLARE_PROMPT_MODEL',
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
] as const;

function decorateVercelResponse(res: ServerResponse): VercelResponse {
  const vRes = res as VercelResponse;
  vRes.status = (code: number) => {
    res.statusCode = code;
    return vRes;
  };
  vRes.json = (body: unknown) => {
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'application/json');
    }
    res.end(JSON.stringify(body));
    return vRes;
  };
  vRes.send = (body: unknown) => {
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
    return vRes;
  };
  vRes.redirect = (statusOrUrl: string | number, url?: string) => {
    const code = typeof statusOrUrl === 'number' ? statusOrUrl : 307;
    const location = typeof statusOrUrl === 'number' ? (url ?? '/') : statusOrUrl;
    res.statusCode = code;
    res.setHeader('Location', location);
    res.end();
    return vRes;
  };
  return vRes;
}

async function readRequestBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

const LOCAL_AI_ROUTES: Record<string, string> = {
  '/api/generate-cover': '/api/generate-cover.ts',
  '/api/generate-goal-guide': '/api/generate-goal-guide.ts',
};

/**
 * Serves `/api/generate-cover` and `/api/generate-goal-guide` directly inside
 * `vite dev` so automatic Cloudflare Workers AI generation works with `bun run dev`.
 */
function localGenerateCoverApiPlugin(mode: string): Plugin {
  return {
    name: 'vision-local-ai-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0] ?? '';
        const modulePath = LOCAL_AI_ROUTES[pathname];
        if (!modulePath) {
          next();
          return;
        }

        // Load latest server-only env vars from .env / .env.local without exposing them to the browser
        const env = loadEnv(mode, process.cwd(), '');
        for (const key of SERVER_ENV_KEYS) {
          if (env[key] !== undefined) {
            process.env[key] = env[key];
          }
        }

        try {
          const rawBody = await readRequestBody(req);
          const vReq = req as VercelRequest;
          vReq.query = {};
          vReq.cookies = {};
          vReq.body = rawBody || undefined;

          const mod = (await server.ssrLoadModule(modulePath)) as {
            default: (r: VercelRequest, s: VercelResponse) => Promise<void>;
          };
          await mod.default(vReq, decorateVercelResponse(res));
        } catch (error) {
          console.error(`[vite${pathname}] Erro:`, error);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error: `Erro interno ao executar ${pathname} em modo dev.`,
              }),
            );
          }
        }
      });
    },
  };
}

// Vision — Vite configuration (saulgabriel)
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), localGenerateCoverApiPlugin(mode)],
  server: {
    port: 5173,
    strictPort: false,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
}));
