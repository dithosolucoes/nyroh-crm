/**
 * Hierarquia Perfil -> BM -> WABA -> números (e templates, pela WABA).
 * Os níveis Perfil, BM e WABA são digitados à mão; o número vem da FluxoAPI (fluxo_instancias).
 * Atrás da flag NYROH_FLUXO_CONTAS. Migração: 2026-12-fluxo-perfis-hierarquia.sql.
 */
import crypto from 'crypto';
import type { PoolSql } from './fluxoContas.js';

export interface PerfilNovo {
  id?: string;
  nome: string;
  cnpj?: string | null;
  observacoes?: string | null;
}

export interface BmNova {
  id?: string;
  perfilId: string;
  nome: string;
  bmId?: string | null;
  cnpj?: string | null;
}

export interface WabaNova {
  id?: string;
  bmId: string;
  wabaId?: string | null;
  nome: string;
  origem?: 'manual' | 'fluxoapi';
}

function novoId(prefixo: string): string {
  return `${prefixo}_${crypto.randomBytes(8).toString('hex')}`;
}

/** Só dígitos. Vazio vira null. CNPJ precisa ter 14 dígitos quando informado. */
function somenteDigitos(valor: string | null | undefined, rotulo: string, tamanhoExato?: number): string | null {
  if (valor === undefined || valor === null || !String(valor).trim()) return null;
  const digitos = String(valor).replace(/\D/g, '');
  if (!digitos) throw new Error(`${rotulo} inválido.`);
  if (tamanhoExato && digitos.length !== tamanhoExato) throw new Error(`${rotulo} deve ter ${tamanhoExato} dígitos.`);
  return digitos;
}

function textoObrigatorio(valor: unknown, rotulo: string, max: number): string {
  const t = String(valor ?? '').trim();
  if (!t) throw new Error(`${rotulo} é obrigatório.`);
  if (t.length > max) throw new Error(`${rotulo} passa de ${max} caracteres.`);
  return t;
}

export async function salvarPerfil(pool: PoolSql, dados: PerfilNovo): Promise<{ id: string }> {
  const nome = textoObrigatorio(dados.nome, 'Nome do perfil', 120);
  const cnpj = somenteDigitos(dados.cnpj, 'CNPJ', 14);
  const observacoes = dados.observacoes ? String(dados.observacoes).trim().slice(0, 500) : null;
  if (dados.id) {
    const r = await pool.query(
      `UPDATE fluxo_perfis SET nome = $2, cnpj = $3, observacoes = $4, atualizado_em = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id`,
      [dados.id, nome, cnpj, observacoes]
    );
    if (!r.rows.length) throw new Error('Perfil não encontrado.');
    return { id: dados.id };
  }
  const id = novoId('perfil');
  await pool.query(`INSERT INTO fluxo_perfis (id, nome, cnpj, observacoes) VALUES ($1, $2, $3, $4)`, [id, nome, cnpj, observacoes]);
  return { id };
}

export async function excluirPerfil(pool: PoolSql, id: string): Promise<void> {
  // BMs e WABAs usam ON DELETE RESTRICT: o banco recusa se ainda houver filhos.
  const filhos = await pool.query(`SELECT COUNT(*)::int AS n FROM fluxo_bms WHERE perfil_id = $1`, [id]);
  if ((filhos.rows[0]?.n ?? 0) > 0) throw new Error('Este perfil ainda tem BMs. Remova as BMs antes.');
  await pool.query(`DELETE FROM fluxo_perfis WHERE id = $1`, [id]);
}

export async function salvarBm(pool: PoolSql, dados: BmNova): Promise<{ id: string }> {
  const nome = textoObrigatorio(dados.nome, 'Nome da BM', 120);
  const bmId = somenteDigitos(dados.bmId, 'ID da BM');
  const cnpj = somenteDigitos(dados.cnpj, 'CNPJ da BM', 14);
  if (dados.id) {
    const r = await pool.query(
      `UPDATE fluxo_bms SET nome = $2, bm_id = $3, cnpj = $4, atualizado_em = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id`,
      [dados.id, nome, bmId, cnpj]
    );
    if (!r.rows.length) throw new Error('BM não encontrada.');
    return { id: dados.id };
  }
  const id = novoId('bm');
  await pool.query(
    `INSERT INTO fluxo_bms (id, perfil_id, nome, bm_id, cnpj) VALUES ($1, $2, $3, $4, $5)`,
    [id, dados.perfilId, nome, bmId, cnpj]
  );
  return { id };
}

export async function salvarWaba(pool: PoolSql, dados: WabaNova): Promise<{ id: string }> {
  const nome = textoObrigatorio(dados.nome, 'Nome da WABA', 120);
  const wabaId = somenteDigitos(dados.wabaId, 'ID da WABA');
  const origem = dados.origem === 'fluxoapi' ? 'fluxoapi' : 'manual';
  if (dados.id) {
    const r = await pool.query(
      `UPDATE fluxo_wabas SET nome = $2, waba_id = $3, atualizado_em = CURRENT_TIMESTAMP WHERE id = $1 RETURNING id`,
      [dados.id, nome, wabaId]
    );
    if (!r.rows.length) throw new Error('WABA não encontrada.');
    return { id: dados.id };
  }
  const id = novoId('waba');
  await pool.query(
    `INSERT INTO fluxo_wabas (id, bm_id, waba_id, nome, origem) VALUES ($1, $2, $3, $4, $5)`,
    [id, dados.bmId, wabaId, nome, origem]
  );
  return { id };
}

/** Árvore completa: perfis -> BMs -> WABAs -> números (da FluxoAPI) e contas sem perfil. */
export async function listarHierarquia(pool: PoolSql) {
  const perfis = await pool.query(`SELECT id, nome, cnpj, observacoes FROM fluxo_perfis ORDER BY nome`);
  const bms = await pool.query(`SELECT id, perfil_id, nome, bm_id, cnpj FROM fluxo_bms ORDER BY nome`);
  const wabas = await pool.query(`SELECT id, bm_id, waba_id, nome, origem FROM fluxo_wabas ORDER BY nome`);
  const numeros = await pool.query(
    `SELECT id, instance_id, numero, waba_id, status_fluxo, modo_fluxo, qualidade, ignorado FROM fluxo_instancias ORDER BY numero NULLS LAST`
  );
  const contas = await pool.query(`SELECT id, nome, perfil_id FROM fluxo_contas ORDER BY nome`);

  return {
    perfis: perfis.rows.map((p) => ({
      id: p.id,
      nome: p.nome,
      cnpj: p.cnpj,
      observacoes: p.observacoes,
      bms: bms.rows
        .filter((b) => b.perfil_id === p.id)
        .map((b) => ({
          id: b.id,
          nome: b.nome,
          bmId: b.bm_id,
          cnpj: b.cnpj,
          wabas: wabas.rows
            .filter((w) => w.bm_id === b.id)
            .map((w) => ({
              id: w.id,
              nome: w.nome,
              wabaId: w.waba_id,
              origem: w.origem,
              numeros: numeros.rows
                .filter((n) => n.waba_id && w.waba_id && String(n.waba_id) === String(w.waba_id))
                .map((n) => ({
                  id: n.id,
                  instanceId: n.instance_id,
                  numero: n.numero,
                  statusFluxo: n.status_fluxo,
                  modoFluxo: n.modo_fluxo,
                  qualidade: n.qualidade,
                  ignorado: n.ignorado
                }))
            }))
        }))
    })),
    contasSemPerfil: contas.rows.filter((c) => !c.perfil_id).map((c) => ({ id: c.id, nome: c.nome })),
    numerosSemWaba: numeros.rows
      .filter((n) => !n.waba_id)
      .map((n) => ({ id: n.id, instanceId: n.instance_id, numero: n.numero }))
  };
}
