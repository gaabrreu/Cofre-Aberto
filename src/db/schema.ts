import { relations } from 'drizzle-orm';
import {
  bigint,
  index,
  integer,
  pgTable,
  serial,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// Esquema relacional público e agregado do Cofre Aberto (nenhum dado pessoal).

// 1. Cadastro oficial de municípios (IBGE Localidades)
export const municipios = pgTable(
  'municipios',
  {
    codigoIbge: text('codigo_ibge').primaryKey(),
    nome: text('nome').notNull(),
    uf: text('uf').notNull(),
    regiao: text('regiao').notNull(),
    atualizadoEm: text('atualizado_em').notNull(),
  },
  (table) => [index('idx_pg_municipios_nome').on(table.nome)],
);

// 2. População anual por município e faixa de porte (IBGE Agregados 4714 / 6579)
export const populacaoAnual = pgTable(
  'populacao_anual',
  {
    id: serial('id').primaryKey(),
    codigoIbge: text('codigo_ibge')
      .notNull()
      .references(() => municipios.codigoIbge, { onDelete: 'cascade' }),
    ano: integer('ano').notNull(),
    populacao: integer('populacao').notNull(),
    faixaPorte: text('faixa_porte').notNull(),
    fonte: text('fonte').notNull(),
    coletadoEm: text('coletado_em').notNull(),
  },
  (table) => [
    uniqueIndex('uq_pg_populacao_mun_ano').on(table.codigoIbge, table.ano),
    index('idx_pg_populacao_faixa_ano').on(table.faixaPorte, table.ano),
  ],
);

// 3. Controle de coletas e cache de 24h por município/ano
export const coletasCache = pgTable(
  'coletas_cache',
  {
    id: serial('id').primaryKey(),
    codigoIbge: text('codigo_ibge')
      .notNull()
      .references(() => municipios.codigoIbge, { onDelete: 'cascade' }),
    ano: integer('ano').notNull(),
    status: text('status').notNull(),
    origem: text('origem').notNull(), // 'api' | 'offline_sample'
    mensagem: text('mensagem'),
    coletadoEm: text('coletado_em').notNull(),
    expiraEm: text('expira_em').notNull(),
  },
  (table) => [uniqueIndex('uq_pg_coleta_mun_ano').on(table.codigoIbge, table.ano)],
);

// 4. Transferências federais na Função 10 (Saúde) em centavos (bigint evita overflow em metrópoles)
export const transferenciasSaude = pgTable(
  'transferencias_saude',
  {
    id: serial('id').primaryKey(),
    coletaId: integer('coleta_id')
      .notNull()
      .references(() => coletasCache.id, { onDelete: 'cascade' }),
    codigoIbge: text('codigo_ibge')
      .notNull()
      .references(() => municipios.codigoIbge, { onDelete: 'cascade' }),
    ano: integer('ano').notNull(),
    mes: integer('mes').notNull(),
    tipoTransferencia: text('tipo_transferencia').notNull(),
    codigoOrgao: text('codigo_orgao').notNull(),
    nomeOrgao: text('nome_orgao').notNull(),
    codigoFuncao: text('codigo_funcao').notNull(),
    nomeFuncao: text('nome_funcao').notNull(),
    codigoPrograma: text('codigo_programa').notNull(),
    nomePrograma: text('nome_programa').notNull(),
    codigoAcao: text('codigo_acao').notNull(),
    nomeAcao: text('nome_acao').notNull(),
    favorecido: text('favorecido').notNull(),
    valorCentavos: bigint('valor_centavos', { mode: 'number' }).notNull(),
  },
  (table) => [
    index('idx_pg_transferencias_mun_ano').on(table.codigoIbge, table.ano),
    index('idx_pg_transferencias_coleta').on(table.coletaId),
  ],
);

export const municipiosRelations = relations(municipios, ({ many }) => ({
  populacoes: many(populacaoAnual),
  coletas: many(coletasCache),
  transferencias: many(transferenciasSaude),
}));

export const coletasCacheRelations = relations(coletasCache, ({ one, many }) => ({
  municipio: one(municipios, {
    fields: [coletasCache.codigoIbge],
    references: [municipios.codigoIbge],
  }),
  transferencias: many(transferenciasSaude),
}));

export const transferenciasSaudeRelations = relations(transferenciasSaude, ({ one }) => ({
  coleta: one(coletasCache, {
    fields: [transferenciasSaude.coletaId],
    references: [coletasCache.id],
  }),
  municipio: one(municipios, {
    fields: [transferenciasSaude.codigoIbge],
    references: [municipios.codigoIbge],
  }),
}));
