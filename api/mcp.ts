/**
 * Vision — Remote MCP Server (Streamable HTTP) for Vercel Serverless Functions
 * Author: saulgabriel
 *
 * Stateless per-request McpServer + StreamableHTTPServerTransport mounted at /api/mcp.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  type AuthenticatedSupabaseContext,
  createAuthenticatedSupabaseClient,
  verifyMcpRequestAuth,
} from './_lib/auth.js';
import { registerVisionTools } from './_lib/tools.js';

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');

  const auth = verifyMcpRequestAuth(req);
  if (!auth.ok) {
    if (auth.status === 401) {
      res.setHeader('WWW-Authenticate', 'Bearer');
    }
    res.status(auth.status).json({
      jsonrpc: '2.0',
      error: {
        code: auth.status === 401 ? -32001 : -32603,
        message: auth.error,
      },
      id: null,
    });
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method Not Allowed. Utilize POST.',
      },
      id: null,
    });
    return;
  }

  let parsedBody: unknown;
  try {
    parsedBody = req.body;
  } catch {
    res.status(400).json({
      jsonrpc: '2.0',
      error: {
        code: -32700,
        message: 'Parse error: Invalid JSON.',
      },
      id: null,
    });
    return;
  }

  // Lazy per-request Supabase authentication: avoids unnecessary sign-in calls
  // on initialize/tools/list and guarantees no cross-request session sharing.
  let authContextPromise: Promise<AuthenticatedSupabaseContext> | null = null;
  const getSupabaseContext = () => {
    if (!authContextPromise) {
      authContextPromise = createAuthenticatedSupabaseClient();
    }
    return authContextPromise;
  };

  const server = new McpServer({
    name: 'vision-finance',
    version: '1.0.0',
  });
  registerVisionTools(server, getSupabaseContext);

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, parsedBody);
  } catch (error) {
    console.error('[api/mcp] Erro ao processar requisição MCP:', error);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: 'Erro interno no servidor MCP.',
        },
        id: null,
      });
    }
  } finally {
    await Promise.allSettled([transport.close(), server.close()]);
  }
}
