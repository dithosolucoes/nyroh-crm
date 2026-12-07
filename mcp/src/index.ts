import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { assertConfigured } from './nyroh.js';
import { registerTools } from './tools.js';

const PORT = Number(process.env.PORT ?? 3000);
const MCP_TOKEN = process.env.MCP_TOKEN ?? '';

if (!MCP_TOKEN || MCP_TOKEN.length < 32) {
  console.error('[mcp] MCP_TOKEN ausente ou curto demais (mínimo 32 caracteres). Recusando iniciar.');
  process.exit(1);
}

function log(msg: string, data: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ t: new Date().toISOString(), msg, ...data }));
}

/** Compara o token em tempo constante. */
function tokenOk(header: string | undefined): boolean {
  const given = (header ?? '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(given);
  const b = Buffer.from(MCP_TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
}

function requireToken(req: Request, res: Response, next: NextFunction): void {
  if (!tokenOk(req.headers.authorization)) {
    res.status(401).json({ error: 'token inválido' });
    return;
  }
  next();
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'nyroh-mcp' });
});

/** Endpoint MCP (Streamable HTTP). Uma instância de servidor por requisição: sem estado entre chamadas. */
app.post('/mcp', requireToken, async (req, res) => {
  const server = new McpServer({ name: 'nyroh-crm', version: '0.1.0' });
  registerTools(server);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => {
    void transport.close();
    void server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    log('erro no MCP', { err: String(err) });
    if (!res.headersSent) res.status(500).json({ error: 'erro interno' });
  }
});

// Sem sessões: GET e DELETE não se aplicam.
app.get('/mcp', (_req, res) => res.status(405).json({ error: 'use POST' }));
app.delete('/mcp', (_req, res) => res.status(405).json({ error: 'use POST' }));

app.listen(PORT, () => {
  try {
    assertConfigured();
    log('nyroh-mcp no ar', { port: PORT });
  } catch (err) {
    log('nyroh-mcp no ar, mas configuração incompleta', { err: (err as Error).message });
  }
});
