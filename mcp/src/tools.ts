import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { nyrohGet } from './nyroh.js';

/** Formato dos leads que o Nyroh devolve em GET /api/leads (campos usados aqui). */
export interface Lead {
  id: string;
  name: string | null;
  phoneNumber: string | null;
  publicUrl?: string | null;
  website?: string | null;
  columnStatus: string;
  salespersonName?: string | null;
  niche?: string | null;
  subStatus?: string | null;
  lossReason?: string | null;
  nextFollowUpAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  hasWhatsAppReply?: boolean;
  respondedAt?: string | null;
  lastWhatsAppMessage?: string | null;
  callCount?: number;
  lastCallAt?: string | null;
  lastCallTag?: string | null;
}

const text = (value: unknown) => ({
  content: [{ type: 'text' as const, text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }],
});

const norm = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const digits = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '');

async function allLeads(): Promise<Lead[]> {
  return nyrohGet<Lead[]>('/api/leads');
}

/** Estado de contato do lead, derivado dos dados do próprio Nyroh. */
function contactState(l: Lead): 'nao_abordado' | 'tentado' | 'respondeu' {
  if (l.hasWhatsAppReply || l.respondedAt) return 'respondeu';
  if ((l.callCount ?? 0) > 0 || l.lastWhatsAppMessage) return 'tentado';
  return 'nao_abordado';
}

export function registerTools(server: McpServer): void {
  server.registerTool(
    'buscar_leads',
    {
      description:
        'Busca leads do CRM por nome, telefone, etapa do pipeline, estado de contato ou vendedor. Retorna no máximo "limite" leads.',
      inputSchema: {
        texto: z.string().optional().describe('Trecho do nome, telefone ou nicho'),
        etapa: z.string().optional().describe('Coluna do pipeline (ex: Leads, Contato, Proposta)'),
        estado: z
          .enum(['nao_abordado', 'tentado', 'respondeu'])
          .optional()
          .describe('nao_abordado: nunca contatado; tentado: ligou ou chamou no WhatsApp sem resposta; respondeu: já respondeu'),
        vendedor: z.string().optional().describe('Nome do vendedor responsável'),
        limite: z.number().int().min(1).max(200).default(50),
      },
    },
    async ({ texto, etapa, estado, vendedor, limite }) => {
      let leads = await allLeads();
      if (texto) {
        const t = norm(texto);
        const d = digits(texto);
        leads = leads.filter(
          (l) => norm(l.name).includes(t) || norm(l.niche).includes(t) || (d.length >= 4 && digits(l.phoneNumber).includes(d)),
        );
      }
      if (etapa) leads = leads.filter((l) => norm(l.columnStatus) === norm(etapa));
      if (estado) leads = leads.filter((l) => contactState(l) === estado);
      if (vendedor) leads = leads.filter((l) => norm(l.salespersonName).includes(norm(vendedor)));
      return text({ total: leads.length, leads: leads.slice(0, limite).map(resumo) });
    },
  );

  server.registerTool(
    'ver_lead',
    {
      description: 'Detalhes completos de um lead, incluindo histórico de ligações e mensagens de WhatsApp.',
      inputSchema: { id: z.string().describe('ID do lead') },
    },
    async ({ id }) => {
      const leads = await allLeads();
      const lead = leads.find((l) => l.id === id);
      if (!lead) return text(`Lead ${id} não encontrado.`);
      const [calls, messages] = await Promise.all([
        nyrohGet(`/api/leads/${encodeURIComponent(id)}/calls`).catch((e: Error) => `erro: ${e.message}`),
        nyrohGet(`/api/leads/${encodeURIComponent(id)}/messages`).catch((e: Error) => `erro: ${e.message}`),
      ]);
      return text({ lead: { ...lead, estado: contactState(lead) }, ligacoes: calls, mensagens: messages });
    },
  );

  server.registerTool(
    'resumo_pipeline',
    {
      description: 'Quantos leads há em cada etapa do pipeline e em cada estado de contato.',
      inputSchema: {},
    },
    async () => {
      const leads = await allLeads();
      const porEtapa: Record<string, number> = {};
      const porEstado: Record<string, number> = { nao_abordado: 0, tentado: 0, respondeu: 0 };
      for (const l of leads) {
        porEtapa[l.columnStatus] = (porEtapa[l.columnStatus] ?? 0) + 1;
        porEstado[contactState(l)]++;
      }
      return text({ total: leads.length, porEtapa, porEstado });
    },
  );

  server.registerTool(
    'follow_ups_pendentes',
    {
      description: 'Leads com retorno agendado até a data informada (padrão: agora), do mais antigo para o mais recente.',
      inputSchema: {
        ate: z.string().optional().describe('Data limite ISO, ex: 2026-12-10T23:59:00-03:00. Padrão: agora.'),
      },
    },
    async ({ ate }) => {
      const limite = ate ? new Date(ate).getTime() : Date.now();
      const leads = (await allLeads())
        .filter((l) => l.nextFollowUpAt && new Date(l.nextFollowUpAt).getTime() <= limite)
        .sort((a, b) => new Date(a.nextFollowUpAt!).getTime() - new Date(b.nextFollowUpAt!).getTime());
      return text({ total: leads.length, leads: leads.map(resumo) });
    },
  );
}

function resumo(l: Lead) {
  return {
    id: l.id,
    nome: l.name,
    telefone: l.phoneNumber,
    etapa: l.columnStatus,
    subStatus: l.subStatus,
    vendedor: l.salespersonName,
    nicho: l.niche,
    estado: contactState(l),
    ligacoes: l.callCount ?? 0,
    ultimaLigacao: l.lastCallAt,
    retornoAgendado: l.nextFollowUpAt,
    ultimaMensagemWhatsApp: l.lastWhatsAppMessage,
  };
}
