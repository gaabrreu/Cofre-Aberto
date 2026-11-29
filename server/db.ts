import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AgrupamentoItem,
  MunicipioResumo,
  SerieMensalItem,
  TendenciaAnualItem,
} from '../src/types/finance.ts';
import {
  classificarFaixaPorte,
  NOMES_MESES_PT,
} from '../src/utils/healthFinance.ts';

export interface TransferenciaRegistro {
  mes: number;
  tipoTransferencia: string;
  codigoOrgao: string;
  nomeOrgao: string;
  codigoFuncao: string;
  nomeFuncao: string;
  codigoPrograma: string;
  nomePrograma: string;
  codigoAcao: string;
  nomeAcao: string;
  favorecido: string;
  valorCentavos: number;
}

export interface ColetaCacheRow {
  id: number;
  codigo_ibge: string;
  ano: number;
  status: string;
  origem: 'api' | 'offline_sample';
  mensagem: string | null;
  coletado_em: string;
  expira_em: string;
}

const DEFAULT_DB_PATH = path.resolve(process.cwd(), process.env.DATABASE_PATH || 'data/cofre_aberto.sqlite');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dir = path.dirname(DEFAULT_DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(DEFAULT_DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  const schemaSql = fs.readFileSync(path.resolve(process.cwd(), 'server/schema.sql'), 'utf-8');
  db.exec(schemaSql);

  dbInstance = db;
  return db;
}

export function upsertMunicipios(municipios: MunicipioResumo[], atualizadoEm: string): void {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO municipios (codigo_ibge, nome, uf, regiao, atualizado_em)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(codigo_ibge) DO UPDATE SET
      nome = excluded.nome,
      uf = excluded.uf,
      regiao = excluded.regiao,
      atualizado_em = excluded.atualizado_em
  `);

  db.exec('BEGIN');
  try {
    for (const m of municipios) {
      stmt.run(m.codigoIbge, m.nome, m.uf, m.regiao, atualizadoEm);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function upsertPopulacoes(
  registros: Array<{ codigoIbge: string; ano: number; populacao: number; fonte: string }>,
  coletadoEm: string,
): void {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO populacao_anual (codigo_ibge, ano, populacao, faixa_porte, fonte, coletado_em)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(codigo_ibge, ano) DO UPDATE SET
      populacao = excluded.populacao,
      faixa_porte = excluded.faixa_porte,
      fonte = excluded.fonte,
      coletado_em = excluded.coletado_em
  `);

  db.exec('BEGIN');
  try {
    for (const r of registros) {
      const faixa = classificarFaixaPorte(r.populacao).id;
      stmt.run(r.codigoIbge, r.ano, r.populacao, faixa, r.fonte, coletadoEm);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function contarMunicipios(): number {
  const db = getDb();
  const row = db.prepare('SELECT COUNT(*) AS total FROM municipios').get() as { total: number };
  return row.total;
}

export function buscarMunicipios(termo: string, limite = 25): MunicipioResumo[] {
  const db = getDb();
  const limpo = termo.trim();
  if (!limpo) {
    const rows = db
      .prepare(
        `SELECT m.codigo_ibge AS codigoIbge, m.nome, m.uf, m.regiao
         FROM municipios m
         LEFT JOIN populacao_anual p ON p.codigo_ibge = m.codigo_ibge AND p.ano = 2025
         ORDER BY COALESCE(p.populacao, 0) DESC, m.nome ASC
         LIMIT ?`,
      )
      .all(limite) as unknown as MunicipioResumo[];
    return rows;
  }

  const like = `%${limpo}%`;
  const startsWith = `${limpo}%`;
  const rows = db
    .prepare(
      `SELECT codigo_ibge AS codigoIbge, nome, uf, regiao
       FROM municipios
       WHERE nome LIKE ? OR uf LIKE ? OR codigo_ibge = ?
       ORDER BY
         CASE WHEN nome LIKE ? THEN 0 ELSE 1 END,
         nome ASC
       LIMIT ?`,
    )
    .all(like, like, limpo, startsWith, limite) as unknown as MunicipioResumo[];
  return rows;
}

export function obterMunicipioPorCodigo(codigoIbge: string): MunicipioResumo | null {
  const db = getDb();
  const row = db
    .prepare('SELECT codigo_ibge AS codigoIbge, nome, uf, regiao FROM municipios WHERE codigo_ibge = ?')
    .get(codigoIbge) as unknown as MunicipioResumo | undefined;
  return row ?? null;
}

export function obterPopulacaoMunicipio(
  codigoIbge: string,
  anoDesejado: number,
): { populacao: number; anoPopulacao: number; fonte: string } | null {
  const db = getDb();
  // Tenta o ano exato primeiro; se ausente (ex: 2023 no IBGE 6579), usa o ano mais próximo disponível
  const exata = db
    .prepare('SELECT populacao, ano AS anoPopulacao, fonte FROM populacao_anual WHERE codigo_ibge = ? AND ano = ?')
    .get(codigoIbge, anoDesejado) as unknown as { populacao: number; anoPopulacao: number; fonte: string } | undefined;
  if (exata) return exata;

  const proxima = db
    .prepare(
      `SELECT populacao, ano AS anoPopulacao, fonte
       FROM populacao_anual
       WHERE codigo_ibge = ?
       ORDER BY ABS(ano - ?) ASC, ano DESC
       LIMIT 1`,
    )
    .get(codigoIbge, anoDesejado) as unknown as { populacao: number; anoPopulacao: number; fonte: string } | undefined;
  return proxima ?? null;
}

export function obterColetaCache(codigoIbge: string, ano: number): ColetaCacheRow | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM coletas_cache WHERE codigo_ibge = ? AND ano = ?')
    .get(codigoIbge, ano) as unknown as ColetaCacheRow | undefined;
  return row ?? null;
}

export function salvarColetaETransferencias(params: {
  codigoIbge: string;
  ano: number;
  status: string;
  origem: 'api' | 'offline_sample';
  mensagem: string | null;
  coletadoEm: string;
  expiraEm: string;
  registros: TransferenciaRegistro[];
}): number {
  const db = getDb();
  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO coletas_cache (codigo_ibge, ano, status, origem, mensagem, coletado_em, expira_em)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(codigo_ibge, ano) DO UPDATE SET
         status = excluded.status,
         origem = excluded.origem,
         mensagem = excluded.mensagem,
         coletado_em = excluded.coletado_em,
         expira_em = excluded.expira_em`,
    ).run(
      params.codigoIbge,
      params.ano,
      params.status,
      params.origem,
      params.mensagem,
      params.coletadoEm,
      params.expiraEm,
    );

    const coleta = db
      .prepare('SELECT id FROM coletas_cache WHERE codigo_ibge = ? AND ano = ?')
      .get(params.codigoIbge, params.ano) as { id: number };

    db.prepare('DELETE FROM transferencias_saude WHERE coleta_id = ?').run(coleta.id);

    const insertTransfer = db.prepare(`
      INSERT INTO transferencias_saude (
        coleta_id, codigo_ibge, ano, mes, tipo_transferencia,
        codigo_orgao, nome_orgao, codigo_funcao, nome_funcao,
        codigo_programa, nome_programa, codigo_acao, nome_acao,
        favorecido, valor_centavos
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const r of params.registros) {
      insertTransfer.run(
        coleta.id,
        params.codigoIbge,
        params.ano,
        r.mes,
        r.tipoTransferencia,
        r.codigoOrgao,
        r.nomeOrgao,
        r.codigoFuncao,
        r.nomeFuncao,
        r.codigoPrograma,
        r.nomePrograma,
        r.codigoAcao,
        r.nomeAcao,
        r.favorecido,
        r.valorCentavos,
      );
    }

    db.exec('COMMIT');
    return coleta.id;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function obterSerieMensal(codigoIbge: string, ano: number): SerieMensalItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT mes, COALESCE(SUM(valor_centavos), 0) AS valorCentavos
       FROM transferencias_saude
       WHERE codigo_ibge = ? AND ano = ?
       GROUP BY mes
       ORDER BY mes ASC`,
    )
    .all(codigoIbge, ano) as unknown as Array<{ mes: number; valorCentavos: number }>;

  const porMes = new Map<number, number>();
  for (const row of rows) {
    porMes.set(row.mes, Number(row.valorCentavos));
  }

  return NOMES_MESES_PT.map((nomeMes, idx) => {
    const mes = idx + 1;
    return {
      mes,
      nomeMes,
      valorCentavos: porMes.get(mes) ?? 0,
    };
  });
}

export function obterAgrupamento(
  codigoIbge: string,
  ano: number,
  tipo: 'programa' | 'acao',
  totalCentavos: number,
): AgrupamentoItem[] {
  const db = getDb();
  const sql =
    tipo === 'programa'
      ? `SELECT codigo_programa AS codigo, nome_programa AS nome,
                COUNT(*) AS quantidadeRegistros,
                COALESCE(SUM(valor_centavos), 0) AS valorCentavos
         FROM transferencias_saude
         WHERE codigo_ibge = ? AND ano = ?
         GROUP BY codigo_programa, nome_programa
         ORDER BY valorCentavos DESC, nome ASC`
      : `SELECT codigo_acao AS codigo, nome_acao AS nome,
                COUNT(*) AS quantidadeRegistros,
                COALESCE(SUM(valor_centavos), 0) AS valorCentavos
         FROM transferencias_saude
         WHERE codigo_ibge = ? AND ano = ?
         GROUP BY codigo_acao, nome_acao
         ORDER BY valorCentavos DESC, nome ASC`;

  const rows = db.prepare(sql).all(codigoIbge, ano) as unknown as Array<{
    codigo: string;
    nome: string;
    quantidadeRegistros: number;
    valorCentavos: number;
  }>;

  return rows.map((r) => ({
    codigo: r.codigo,
    nome: r.nome,
    tipo,
    quantidadeRegistros: Number(r.quantidadeRegistros),
    valorCentavos: Number(r.valorCentavos),
    percentualTotal: totalCentavos > 0 ? Number(((Number(r.valorCentavos) / totalCentavos) * 100).toFixed(2)) : 0,
  }));
}

export function obterTendenciaHistorica(codigoIbge: string): TendenciaAnualItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.ano, c.origem,
              COALESCE(SUM(t.valor_centavos), 0) AS totalCentavos,
              (
                SELECT p.populacao
                FROM populacao_anual p
                WHERE p.codigo_ibge = c.codigo_ibge
                ORDER BY ABS(p.ano - c.ano) ASC, p.ano DESC
                LIMIT 1
              ) AS populacao
       FROM coletas_cache c
       LEFT JOIN transferencias_saude t ON t.coleta_id = c.id
       WHERE c.codigo_ibge = ?
       GROUP BY c.id, c.ano, c.origem
       ORDER BY c.ano ASC`,
    )
    .all(codigoIbge) as unknown as Array<{
    ano: number;
    origem: 'api' | 'offline_sample';
    totalCentavos: number;
    populacao: number | null;
  }>;

  return rows.map((r) => {
    const total = Number(r.totalCentavos);
    const pop = r.populacao ? Number(r.populacao) : null;
    return {
      ano: Number(r.ano),
      totalCentavos: total,
      populacao: pop,
      perCapitaCentavos: pop && pop > 0 ? Math.round(total / pop) : null,
      origem: r.origem,
    };
  });
}

export function obterPerCapitasDaFaixa(faixaId: string, ano: number): number[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.codigo_ibge,
              COALESCE(SUM(t.valor_centavos), 0) AS totalCentavos,
              (
                SELECT p.populacao
                FROM populacao_anual p
                WHERE p.codigo_ibge = c.codigo_ibge
                ORDER BY ABS(p.ano - c.ano) ASC, p.ano DESC
                LIMIT 1
              ) AS populacao,
              (
                SELECT p.faixa_porte
                FROM populacao_anual p
                WHERE p.codigo_ibge = c.codigo_ibge
                ORDER BY ABS(p.ano - c.ano) ASC, p.ano DESC
                LIMIT 1
              ) AS faixa_porte
       FROM coletas_cache c
       INNER JOIN transferencias_saude t ON t.coleta_id = c.id
       WHERE c.ano = ?
       GROUP BY c.id, c.codigo_ibge`,
    )
    .all(ano) as unknown as Array<{
    codigo_ibge: string;
    totalCentavos: number;
    populacao: number | null;
    faixa_porte: string | null;
  }>;

  const resultado: number[] = [];
  for (const r of rows) {
    if (r.faixa_porte === faixaId && r.populacao && r.populacao > 0) {
      resultado.push(Math.round(Number(r.totalCentavos) / Number(r.populacao)));
    }
  }
  return resultado;
}

export function obterResumoFaixasNoBanco(ano: number): Array<{ faixaId: string; municipiosEmCache: number }> {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT faixa_porte AS faixaId, COUNT(*) AS municipiosEmCache
       FROM (
         SELECT DISTINCT c.codigo_ibge,
           (
             SELECT p.faixa_porte
             FROM populacao_anual p
             WHERE p.codigo_ibge = c.codigo_ibge
             ORDER BY ABS(p.ano - c.ano) ASC, p.ano DESC
             LIMIT 1
           ) AS faixa_porte
         FROM coletas_cache c
         WHERE c.ano = ?
       )
       WHERE faixa_porte IS NOT NULL
       GROUP BY faixa_porte`,
    )
    .all(ano) as unknown as Array<{ faixaId: string; municipiosEmCache: number }>;
  return rows;
}
