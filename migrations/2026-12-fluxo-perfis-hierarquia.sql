-- Migração 0014: hierarquia Perfil -> BM -> WABA (os números e templates ficam ligados à WABA).
-- Aditiva e idempotente: só CREATE ... IF NOT EXISTS e ADD COLUMN IF NOT EXISTS. Não apaga nada.
-- NÃO aplicar em produção sem backup do Postgres e OK do Thomas.
-- Atrás da flag NYROH_FLUXO_CONTAS: sem a flag, estas tabelas não são usadas pelo sistema.

-- Perfil: a empresa ou cliente. Preenchido à mão.
CREATE TABLE IF NOT EXISTS fluxo_perfis (
  id VARCHAR(64) PRIMARY KEY,
  nome VARCHAR(120) NOT NULL,
  cnpj VARCHAR(18),
  observacoes VARCHAR(500),
  criado_em TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- BM (Business Manager) de um perfil. bm_id pode ficar vazio até ser digitado.
CREATE TABLE IF NOT EXISTS fluxo_bms (
  id VARCHAR(64) PRIMARY KEY,
  perfil_id VARCHAR(64) NOT NULL REFERENCES fluxo_perfis(id) ON DELETE RESTRICT,
  nome VARCHAR(120) NOT NULL,
  bm_id VARCHAR(64) UNIQUE,
  cnpj VARCHAR(18),
  criado_em TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS fluxo_bms_perfil ON fluxo_bms (perfil_id);

-- WABA (conta de WhatsApp Business) de uma BM. origem: 'manual' (digitada) ou 'fluxoapi' (veio do waba_id).
CREATE TABLE IF NOT EXISTS fluxo_wabas (
  id VARCHAR(64) PRIMARY KEY,
  bm_id VARCHAR(64) NOT NULL REFERENCES fluxo_bms(id) ON DELETE RESTRICT,
  waba_id VARCHAR(64) UNIQUE,
  nome VARCHAR(120) NOT NULL,
  origem VARCHAR(16) NOT NULL DEFAULT 'manual',
  criado_em TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS fluxo_wabas_bm ON fluxo_wabas (bm_id);

-- Liga cada conta FluxoAPI a um perfil (opcional: conta antiga pode ficar sem perfil).
ALTER TABLE fluxo_contas ADD COLUMN IF NOT EXISTS perfil_id VARCHAR(64) REFERENCES fluxo_perfis(id) ON DELETE SET NULL;
