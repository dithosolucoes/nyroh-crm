import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';

/**
 * Hierarquia da FluxoAPI: Perfil -> BM -> WABA -> números.
 * Perfil, BM e WABA são digitados à mão. Os números vêm da FluxoAPI e aparecem dentro da WABA deles.
 * Templates são da WABA (por isso ficam ligados a ela).
 */

interface NumeroDaWaba {
  id: string;
  instanceId: string | null;
  numero: string | null;
  statusFluxo: string | null;
  modoFluxo: string | null;
  qualidade: string | null;
  ignorado: boolean;
}

interface WabaDaBm {
  id: string;
  nome: string;
  wabaId: string | null;
  origem: 'manual' | 'fluxoapi';
  numeros: NumeroDaWaba[];
}

interface BmDoPerfil {
  id: string;
  nome: string;
  bmId: string | null;
  cnpj: string | null;
  wabas: WabaDaBm[];
}

interface PerfilDaHierarquia {
  id: string;
  nome: string;
  cnpj: string | null;
  observacoes: string | null;
  bms: BmDoPerfil[];
}

interface Hierarquia {
  perfis: PerfilDaHierarquia[];
  contasSemPerfil: Array<{ id: string; nome: string }>;
  numerosSemWaba: Array<{ id: string; instanceId: string | null; numero: string | null }>;
}

interface ModeloTela {
  nome: string;
  idioma: string;
  status: string;
  categoria: string | null;
  sincronizadoEm: string | null;
}

interface Props {
  onShowToast: (msg: string) => void;
}

async function lerJson(res: Response): Promise<any> {
  return res.json().catch(() => ({}));
}

/** Etiqueta que mostra se o dado foi digitado ou veio da FluxoAPI. */
function Origem({ origem }: { origem: 'manual' | 'fluxoapi' }) {
  const digitado = origem === 'manual';
  return (
    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${digitado ? 'bg-neutral-100 text-neutral-700' : 'bg-sky-100 text-sky-800'}`}>
      {digitado ? 'digitado' : 'puxado da FluxoAPI'}
    </span>
  );
}

export function PerfisFluxo({ onShowToast }: Props) {
  const [dados, setDados] = useState<Hierarquia | null>(null);
  const [indisponivel, setIndisponivel] = useState(false);
  const [novoPerfil, setNovoPerfil] = useState({ nome: '', cnpj: '', observacoes: '' });
  const [novaBm, setNovaBm] = useState<Record<string, { nome: string; bmId: string; cnpj: string }>>({});
  const [novaWaba, setNovaWaba] = useState<Record<string, { nome: string; wabaId: string }>>({});
  const [modelos, setModelos] = useState<Record<string, ModeloTela[]>>({});
  const [filtroStatus, setFiltroStatus] = useState<Record<string, string>>({});

  async function carregarModelos(wabaId: string) {
    const filtro = filtroStatus[wabaId] || '';
    const res = await apiFetch(`/api/admin/fluxo/wabas/${wabaId}/modelos${filtro ? `?status=${filtro}` : ''}`);
    const d = await lerJson(res);
    if (!res.ok) return onShowToast(d?.error || 'Não foi possível listar os modelos.');
    setModelos((m) => ({ ...m, [wabaId]: d.modelos || [] }));
  }

  async function puxarModelos(instanceId: string, wabaId: string | null) {
    const res = await apiFetch(`/api/admin/fluxo/instancias/${instanceId}/modelos/sincronizar`, { method: 'POST' });
    const d = await lerJson(res);
    if (!res.ok) return onShowToast(d?.error || 'Não foi possível puxar os modelos.');
    onShowToast(`${d.gravados} modelo(s) aprovado(s) guardado(s) na WABA.`);
    await carregar();
    if (d.wabaId || wabaId) await carregarModelos(String(d.wabaId || wabaId));
  }

  async function carregar() {
    try {
      const res = await apiFetch('/api/admin/fluxo/hierarquia');
      if (res.status === 404) {
        setIndisponivel(true);
        return;
      }
      if (!res.ok) throw new Error();
      setDados(await lerJson(res));
    } catch {
      onShowToast('Não foi possível carregar os perfis.');
    }
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function enviar(url: string, corpo: unknown, metodo: 'POST' | 'DELETE' = 'POST'): Promise<boolean> {
    const res = await apiFetch(url, {
      method: metodo,
      headers: { 'Content-Type': 'application/json' },
      body: metodo === 'DELETE' ? undefined : JSON.stringify(corpo),
    });
    const d = await lerJson(res);
    if (!res.ok) {
      onShowToast(d?.error || 'Não foi possível salvar.');
      return false;
    }
    await carregar();
    return true;
  }

  if (indisponivel) return null;

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-bold">Perfis e WABAs</h2>
        <p className="text-sm text-neutral-600">
          Organize por empresa: cada perfil tem as BMs, cada BM tem as WABAs, e cada WABA tem os números e os templates.
        </p>
      </div>

      {(dados?.perfis || []).map((perfil) => (
        <div key={perfil.id} className="border rounded-lg p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-bold">{perfil.nome}</div>
              <div className="text-xs text-neutral-600">CNPJ: {perfil.cnpj || 'não informado'}</div>
              {perfil.observacoes && <div className="text-xs text-neutral-600">{perfil.observacoes}</div>}
            </div>
            <button
              type="button"
              className="text-xs text-red-700 underline"
              onClick={() => enviar(`/api/admin/fluxo/perfis/${perfil.id}`, null, 'DELETE')}
            >
              Excluir perfil
            </button>
          </div>

          {perfil.bms.map((bm) => (
            <div key={bm.id} className="ml-3 border-l-2 pl-3 space-y-2">
              <div className="text-sm font-semibold">
                BM: {bm.nome} <span className="text-xs font-normal text-neutral-600">ID {bm.bmId || 'não informado'} · CNPJ {bm.cnpj || 'não informado'}</span>
              </div>

              {bm.wabas.map((waba) => (
                <div key={waba.id} className="ml-3 border-l-2 pl-3 space-y-1">
                  <div className="text-sm">
                    WABA: {waba.nome} <span className="text-xs text-neutral-600">ID {waba.wabaId || 'não informado'}</span> <Origem origem={waba.origem} />
                  </div>
                  {waba.numeros.length === 0 ? (
                    <div className="text-xs text-neutral-500">Nenhum número nesta WABA ainda.</div>
                  ) : (
                    waba.numeros.map((n) => (
                      <div key={n.id} className="text-xs ml-3 flex flex-wrap items-center gap-2">
                        <span>Número {n.numero || n.instanceId} · {n.statusFluxo || 'status desconhecido'} · {n.modoFluxo || 'modo desconhecido'}{n.ignorado ? ' · ignorado' : ''}</span>
                        {n.instanceId && (
                          <button type="button" className="underline text-sky-800" onClick={() => puxarModelos(n.instanceId as string, waba.wabaId)}>
                            Puxar modelos aprovados deste número
                          </button>
                        )}
                      </div>
                    ))
                  )}

                  {waba.wabaId && (
                    <div className="ml-3 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold">Modelos da WABA</span>
                        <select
                          className="border rounded px-1 py-0.5 text-xs"
                          value={filtroStatus[waba.wabaId] || ''}
                          onChange={(e) => setFiltroStatus({ ...filtroStatus, [waba.wabaId as string]: e.target.value })}
                        >
                          <option value="">Todos</option>
                          <option value="APPROVED">Aprovados</option>
                          <option value="PENDING">Em análise</option>
                          <option value="REJECTED">Rejeitados</option>
                        </select>
                        <button type="button" className="underline" onClick={() => carregarModelos(waba.wabaId as string)}>Ver modelos</button>
                      </div>
                      {(modelos[waba.wabaId] || []).map((m) => (
                        <div key={`${m.nome}-${m.idioma}`} className="text-xs ml-3">
                          {m.nome} · {m.idioma} · {m.status}{m.categoria ? ` · ${m.categoria}` : ''}
                        </div>
                      ))}
                      {modelos[waba.wabaId] && modelos[waba.wabaId].length === 0 && (
                        <div className="text-xs ml-3 text-neutral-500">Nenhum modelo guardado. Puxe pelo número.</div>
                      )}
                    </div>
                  )}
                </div>
              ))}

              <div className="ml-3 flex flex-wrap gap-2 items-end">
                <input
                  className="border rounded px-2 py-1 text-xs"
                  placeholder="Nome da WABA"
                  value={novaWaba[bm.id]?.nome || ''}
                  onChange={(e) => setNovaWaba({ ...novaWaba, [bm.id]: { wabaId: novaWaba[bm.id]?.wabaId || '', nome: e.target.value } })}
                />
                <input
                  className="border rounded px-2 py-1 text-xs"
                  placeholder="ID da WABA (opcional)"
                  value={novaWaba[bm.id]?.wabaId || ''}
                  onChange={(e) => setNovaWaba({ ...novaWaba, [bm.id]: { nome: novaWaba[bm.id]?.nome || '', wabaId: e.target.value } })}
                />
                <button
                  type="button"
                  className="text-xs px-2 py-1 rounded bg-neutral-900 text-white"
                  onClick={async () => {
                    const v = novaWaba[bm.id];
                    if (!v?.nome) return onShowToast('Dê um nome para a WABA.');
                    if (await enviar('/api/admin/fluxo/wabas', { bmId: bm.id, nome: v.nome, wabaId: v.wabaId || null, origem: 'manual' })) {
                      setNovaWaba({ ...novaWaba, [bm.id]: { nome: '', wabaId: '' } });
                    }
                  }}
                >
                  Adicionar WABA
                </button>
              </div>
            </div>
          ))}

          <div className="ml-3 flex flex-wrap gap-2 items-end">
            <input
              className="border rounded px-2 py-1 text-xs"
              placeholder="Nome da BM"
              value={novaBm[perfil.id]?.nome || ''}
              onChange={(e) => setNovaBm({ ...novaBm, [perfil.id]: { nome: e.target.value, bmId: novaBm[perfil.id]?.bmId || '', cnpj: novaBm[perfil.id]?.cnpj || '' } })}
            />
            <input
              className="border rounded px-2 py-1 text-xs"
              placeholder="ID da BM (opcional)"
              value={novaBm[perfil.id]?.bmId || ''}
              onChange={(e) => setNovaBm({ ...novaBm, [perfil.id]: { nome: novaBm[perfil.id]?.nome || '', bmId: e.target.value, cnpj: novaBm[perfil.id]?.cnpj || '' } })}
            />
            <input
              className="border rounded px-2 py-1 text-xs"
              placeholder="CNPJ da BM (opcional)"
              value={novaBm[perfil.id]?.cnpj || ''}
              onChange={(e) => setNovaBm({ ...novaBm, [perfil.id]: { nome: novaBm[perfil.id]?.nome || '', bmId: novaBm[perfil.id]?.bmId || '', cnpj: e.target.value } })}
            />
            <button
              type="button"
              className="text-xs px-2 py-1 rounded bg-neutral-900 text-white"
              onClick={async () => {
                const v = novaBm[perfil.id];
                if (!v?.nome) return onShowToast('Dê um nome para a BM.');
                if (await enviar('/api/admin/fluxo/bms', { perfilId: perfil.id, nome: v.nome, bmId: v.bmId || null, cnpj: v.cnpj || null })) {
                  setNovaBm({ ...novaBm, [perfil.id]: { nome: '', bmId: '', cnpj: '' } });
                }
              }}
            >
              Adicionar BM
            </button>
          </div>
        </div>
      ))}

      <div className="border rounded-lg p-4 space-y-2">
        <div className="font-semibold text-sm">Novo perfil</div>
        <div className="flex flex-wrap gap-2 items-end">
          <input className="border rounded px-2 py-1 text-xs" placeholder="Nome" value={novoPerfil.nome} onChange={(e) => setNovoPerfil({ ...novoPerfil, nome: e.target.value })} />
          <input className="border rounded px-2 py-1 text-xs" placeholder="CNPJ" value={novoPerfil.cnpj} onChange={(e) => setNovoPerfil({ ...novoPerfil, cnpj: e.target.value })} />
          <input className="border rounded px-2 py-1 text-xs" placeholder="Observações" value={novoPerfil.observacoes} onChange={(e) => setNovoPerfil({ ...novoPerfil, observacoes: e.target.value })} />
          <button
            type="button"
            className="text-xs px-2 py-1 rounded bg-neutral-900 text-white"
            onClick={async () => {
              if (!novoPerfil.nome) return onShowToast('Dê um nome ao perfil.');
              if (await enviar('/api/admin/fluxo/perfis', novoPerfil)) setNovoPerfil({ nome: '', cnpj: '', observacoes: '' });
            }}
          >
            Criar perfil
          </button>
        </div>
      </div>

      {dados && dados.contasSemPerfil.length > 0 && (
        <div className="text-xs text-neutral-600">Contas FluxoAPI sem perfil: {dados.contasSemPerfil.map((c) => c.nome).join(', ')}</div>
      )}
      {dados && dados.numerosSemWaba.length > 0 && (
        <div className="text-xs text-neutral-600">Números ainda sem WABA: {dados.numerosSemWaba.map((n) => n.numero || n.instanceId).join(', ')}</div>
      )}
    </section>
  );
}
