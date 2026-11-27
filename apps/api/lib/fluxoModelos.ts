/**
 * Modelos de mensagem guardados pela WABA. O modelo pertence à WABA, não ao número:
 * dois números da mesma WABA veem a mesma lista.
 * Atrás da flag NYROH_FLUXO_CONTAS. Migração: 2026-12-fluxo-modelos-waba.sql.
 */
import type { PoolSql } from './fluxoContas.js';

export interface ModeloDaFluxo {
  name?: string;
  language?: string;
  status?: string;
  category?: string;
  [chave: string]: unknown;
}

export interface ModeloListado {
  nome: string;
  idioma: string;
  status: string;
  categoria: string | null;
  sincronizadoEm: string | null;
}

/** Grava (ou atualiza) os modelos de uma WABA. Devolve quantos foram gravados. */
export async function gravarModelosDaWaba(pool: PoolSql, wabaId: string, modelos: ModeloDaFluxo[]): Promise<number> {
  let gravados = 0;
  for (const m of modelos) {
    const nome = String(m.name || '').trim();
    if (!nome) continue;
    const idioma = String(m.language || 'pt_BR');
    const status = String(m.status || 'APPROVED').toUpperCase();
    const categoria = m.category ? String(m.category) : null;
    await pool.query(
      `INSERT INTO fluxo_modelos (waba_id, nome, idioma, status, categoria, dados, sincronizado_em)
       VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
       ON CONFLICT (waba_id, nome, idioma)
       DO UPDATE SET status = EXCLUDED.status, categoria = EXCLUDED.categoria, dados = EXCLUDED.dados, sincronizado_em = CURRENT_TIMESTAMP`,
      [wabaId, nome, idioma, status, categoria, JSON.stringify(m)]
    );
    gravados++;
  }
  return gravados;
}

/** Guarda em qual WABA o número está (vem do waba_id da FluxoAPI). */
export async function definirWabaDoNumero(pool: PoolSql, instanceId: string, wabaId: string): Promise<void> {
  await pool.query(
    `UPDATE fluxo_instancias SET waba_id = $2, atualizado_em = CURRENT_TIMESTAMP WHERE instance_id = $1`,
    [instanceId, wabaId]
  );
}

/** Modelos de uma WABA. status opcional (APPROVED, PENDING, REJECTED, PAUSED...). */
export async function listarModelosDaWaba(pool: PoolSql, wabaId: string, status?: string): Promise<ModeloListado[]> {
  const r = status
    ? await pool.query(
        `SELECT nome, idioma, status, categoria, sincronizado_em FROM fluxo_modelos WHERE waba_id = $1 AND status = $2 ORDER BY nome`,
        [wabaId, status.toUpperCase()]
      )
    : await pool.query(
        `SELECT nome, idioma, status, categoria, sincronizado_em FROM fluxo_modelos WHERE waba_id = $1 ORDER BY status, nome`,
        [wabaId]
      );
  return r.rows.map((linha) => ({
    nome: linha.nome,
    idioma: linha.idioma,
    status: linha.status,
    categoria: linha.categoria,
    sincronizadoEm: linha.sincronizado_em ? new Date(linha.sincronizado_em).toISOString() : null,
  }));
}
