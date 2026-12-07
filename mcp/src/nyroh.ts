/**
 * Cliente somente-leitura da API do Nyroh CRM.
 * Faz login com e-mail e senha (variáveis de ambiente), guarda o token de sessão
 * e refaz o login automaticamente quando o token expira.
 */

const BASE_URL = (process.env.NYROH_URL ?? '').replace(/\/+$/, '');
const EMAIL = process.env.NYROH_EMAIL ?? '';
const PASSWORD = process.env.NYROH_PASSWORD ?? '';

let token: string | null = null;

export class NyrohError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function assertConfigured(): void {
  const missing = ['NYROH_URL', 'NYROH_EMAIL', 'NYROH_PASSWORD'].filter((k) => !process.env[k]);
  if (missing.length) throw new Error(`Variáveis faltando no MCP: ${missing.join(', ')}`);
}

async function login(): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
  if (!res.ok || !data.token) {
    throw new NyrohError(`Login no Nyroh falhou (HTTP ${res.status}): ${data.error ?? 'sem detalhes'}`, res.status);
  }
  token = data.token;
  return token;
}

/** GET autenticado. Em 401, faz login de novo uma vez e tenta outra vez. */
export async function nyrohGet<T = unknown>(path: string): Promise<T> {
  assertConfigured();
  const attempt = async (): Promise<Response> => {
    const current = token ?? (await login());
    return fetch(`${BASE_URL}${path}`, {
      headers: { authorization: `Bearer ${current}`, accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    });
  };

  let res = await attempt();
  if (res.status === 401) {
    token = null;
    res = await attempt();
  }
  if (!res.ok) throw new NyrohError(`Nyroh respondeu HTTP ${res.status} em ${path}`, res.status);
  return (await res.json()) as T;
}
