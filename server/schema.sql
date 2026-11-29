-- Esquema relacional do Cofre Aberto (SQLite)
-- Mantém apenas dados públicos e agregados (nenhum dado pessoal).

PRAGMA foreign_keys = ON;

-- 1. Cadastro oficial de municípios (IBGE Localidades)
CREATE TABLE IF NOT EXISTS municipios (
  codigo_ibge TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  uf TEXT NOT NULL,
  regiao TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);

-- 2. População anual por município e faixa de porte (IBGE Agregados 4714 / 6579)
CREATE TABLE IF NOT EXISTS populacao_anual (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo_ibge TEXT NOT NULL,
  ano INTEGER NOT NULL,
  populacao INTEGER NOT NULL,
  faixa_porte TEXT NOT NULL,
  fonte TEXT NOT NULL,
  coletado_em TEXT NOT NULL,
  UNIQUE (codigo_ibge, ano),
  FOREIGN KEY (codigo_ibge) REFERENCES municipios(codigo_ibge) ON DELETE CASCADE
);

-- 3. Registro de coletas e controle de cache (TTL 24h)
CREATE TABLE IF NOT EXISTS coletas_cache (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo_ibge TEXT NOT NULL,
  ano INTEGER NOT NULL,
  status TEXT NOT NULL,
  origem TEXT NOT NULL CHECK (origem IN ('api', 'offline_sample')),
  mensagem TEXT,
  coletado_em TEXT NOT NULL,
  expira_em TEXT NOT NULL,
  UNIQUE (codigo_ibge, ano),
  FOREIGN KEY (codigo_ibge) REFERENCES municipios(codigo_ibge) ON DELETE CASCADE
);

-- 4. Transferências federais na função Saúde (código 10) detalhadas por mês, programa e ação
CREATE TABLE IF NOT EXISTS transferencias_saude (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  coleta_id INTEGER NOT NULL,
  codigo_ibge TEXT NOT NULL,
  ano INTEGER NOT NULL,
  mes INTEGER NOT NULL CHECK (mes >= 1 AND mes <= 12),
  tipo_transferencia TEXT NOT NULL,
  codigo_orgao TEXT NOT NULL,
  nome_orgao TEXT NOT NULL,
  codigo_funcao TEXT NOT NULL,
  nome_funcao TEXT NOT NULL,
  codigo_programa TEXT NOT NULL,
  nome_programa TEXT NOT NULL,
  codigo_acao TEXT NOT NULL,
  nome_acao TEXT NOT NULL,
  favorecido TEXT NOT NULL,
  valor_centavos INTEGER NOT NULL CHECK (valor_centavos >= 0),
  FOREIGN KEY (coleta_id) REFERENCES coletas_cache(id) ON DELETE CASCADE,
  FOREIGN KEY (codigo_ibge) REFERENCES municipios(codigo_ibge) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_municipios_nome ON municipios(nome);
CREATE INDEX IF NOT EXISTS idx_populacao_faixa_ano ON populacao_anual(faixa_porte, ano);
CREATE INDEX IF NOT EXISTS idx_transferencias_mun_ano ON transferencias_saude(codigo_ibge, ano);
CREATE INDEX IF NOT EXISTS idx_transferencias_coleta ON transferencias_saude(coleta_id);
