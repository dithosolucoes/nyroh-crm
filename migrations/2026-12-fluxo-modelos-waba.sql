-- Migração 0015: modelos de mensagem guardados pela WABA (não pelo número).
-- Aditiva e idempotente: só CREATE ... IF NOT EXISTS. Não apaga nada.
-- NÃO aplicar em produção sem backup do Postgres e OK do Thomas.
-- Atrás da flag NYROH_FLUXO_CONTAS.

CREATE TABLE IF NOT EXISTS fluxo_modelos (
  waba_id VARCHAR(64) NOT NULL,
  nome VARCHAR(512) NOT NULL,
  idioma VARCHAR(16) NOT NULL,
  status VARCHAR(16) NOT NULL,
  categoria VARCHAR(32),
  dados JSONB,
  sincronizado_em TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (waba_id, nome, idioma)
);

CREATE INDEX IF NOT EXISTS fluxo_modelos_waba_status ON fluxo_modelos (waba_id, status);
