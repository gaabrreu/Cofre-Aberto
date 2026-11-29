import { and, asc, eq, ilike, or, sql } from 'drizzle-orm';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AgrupamentoItem,
  MunicipioResumo,
  SerieMensalItem,
  TendenciaAnualItem,
} from '../types/finance.ts';
import { classificarFaixaPorte, NOMES_MESES_PT } from '../utils/healthFinance.ts';
import type { TransferenciaRegistro } from '../../server/db.ts';
import { construirRegistrosOfflineParaMunicipio } from '../../server/seed.ts';
import { db } from './index.ts';
import {
  coletasCache,
  municipios,
  populacaoAnual,
  transferenciasSaude,
} from './schema.ts';

interface IbgeMunicipiosArquivo {
  atualizado_em: string;
  municipios: Array<{
    codigo_ibge: string;
    nome: string;
    uf: string;
    regiao: string;
  }>;
}

interface IbgePopulacaoArquivo {
  atualizado_em: string;
  populacao: Record<string, Record<string, number>>;
}

interface TransferenciasSampleArquivo {
  dataReferencia: string;
  municipios: Array<{
    codigoIbge: string;
    nome: string;
    uf: string;
    anos: Record<string, number>;
  }>;
}

let seedPromise: Promise<void> | null = null;

/**
 * Garante sob demanda (lazy, nunca no boot do servidor) que o Cloud SQL PostgreSQL
 * contenha os municípios e populações do IBGE + amostras de contingência.
 */
export async function ensureSeededPostgres(): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const existing = await db.select({ codigoIbge: municipios.codigoIbge }).from(municipios).limit(1);
      if (existing.length > 0) return;

      const munPath = path.resolve(process.cwd(), 'data/ibge-municipios.json');
      const popPath = path.resolve(process.cwd(), 'data/ibge-populacao.json');
      const samplePath = path.resolve(process.cwd(), 'data/transferencias-sample.json');

      const munData = JSON.parse(fs.readFileSync(munPath, 'utf-8')) as IbgeMunicipiosArquivo;
      const munRows = munData.municipios.map((m) => ({
        codigoIbge: m.codigo_ibge,
        nome: m.nome,
        uf: m.uf,
        regiao: m.regiao,
        atualizadoEm: munData.atualizado_em,
      }));

      for (let i = 0; i < munRows.length; i += 500) {
        await db.insert(municipios).values(munRows.slice(i, i + 500)).onConflictDoNothing();
      }

      const popData = JSON.parse(fs.readFileSync(popPath, 'utf-8')) as IbgePopulacaoArquivo;
      const popRows: Array<{
        codigoIbge: string;
        ano: number;
        populacao: number;
        faixaPorte: string;
        fonte: string;
        coletadoEm: string;
      }> = [];

      for (const [codigoIbge, anos] of Object.entries(popData.populacao)) {
        for (const [anoStr, pop] of Object.entries(anos)) {
          const ano = Number(anoStr);
          const populacao = Number(pop);
          popRows.push({
            codigoIbge,
            ano,
            populacao,
            faixaPorte: classificarFaixaPorte(populacao).id,
            fonte: ano === 2022 ? 'IBGE Censo Demográfico 2022 (Agregado 4714)' : `IBGE Estimativa (${ano})`,
            coletadoEm: popData.atualizado_em,
          });
        }
      }

      for (let i = 0; i < popRows.length; i += 500) {
        await db.insert(populacaoAnual).values(popRows.slice(i, i + 500)).onConflictDoNothing();
      }

      const sample = JSON.parse(fs.readFileSync(samplePath, 'utf-8')) as TransferenciasSampleArquivo;
      const agoraIso = `${sample.dataReferencia}T12:00:00.000Z`;
      const expiraIso = new Date(Date.now() - 1000).toISOString();

      for (const mun of sample.municipios) {
        for (const anoStr of Object.keys(mun.anos)) {
          const ano = Number(anoStr);
          const jaExiste = await db
            .select({ id: coletasCache.id, origem: coletasCache.origem })
            .from(coletasCache)
            .where(and(eq(coletasCache.codigoIbge, mun.codigoIbge), eq(coletasCache.ano, ano)))
            .limit(1);

          if (jaExiste.length > 0 && jaExiste[0].origem === 'api') continue;

          const { registros } = construirRegistrosOfflineParaMunicipio(mun.codigoIbge, mun.nome, ano, null);
          await pgSalvarColetaETransferencias({
            codigoIbge: mun.codigoIbge,
            ano,
            status: 'offline_sample',
            origem: 'offline_sample',
            mensagem: `Dados de ${sample.dataReferencia} (modo offline)`,
            coletadoEm: agoraIso,
            expiraEm: expiraIso,
            registros,
          });
        }
      }
    } catch (error) {
      seedPromise = null;
      console.error('Database seed failed:', error);
      throw new Error('Falha ao inicializar dados de referência no banco.', { cause: error });
    }
  })();

  return seedPromise;
}

export async function pgBuscarMunicipios(termo: string, limite = 25): Promise<MunicipioResumo[]> {
  try {
    await ensureSeededPostgres();
    const limpo = termo.trim();
    if (!limpo) {
      const rows = await db
        .select({
          codigoIbge: municipios.codigoIbge,
          nome: municipios.nome,
          uf: municipios.uf,
          regiao: municipios.regiao,
        })
        .from(municipios)
        .orderBy(asc(municipios.nome))
        .limit(limite);
      return rows;
    }

    const pattern = `%${limpo}%`;
    const rows = await db
      .select({
        codigoIbge: municipios.codigoIbge,
        nome: municipios.nome,
        uf: municipios.uf,
        regiao: municipios.regiao,
      })
      .from(municipios)
      .where(or(ilike(municipios.nome, pattern), ilike(municipios.uf, pattern), eq(municipios.codigoIbge, limpo)))
      .orderBy(asc(municipios.nome))
      .limit(limite);
    return rows;
  } catch (error) {
    console.error('Database query failed in pgBuscarMunicipios:', error);
    throw new Error('Não foi possível consultar a lista de municípios.', { cause: error });
  }
}

export async function pgObterMunicipioPorCodigo(codigoIbge: string): Promise<MunicipioResumo | null> {
  try {
    await ensureSeededPostgres();
    const rows = await db
      .select({
        codigoIbge: municipios.codigoIbge,
        nome: municipios.nome,
        uf: municipios.uf,
        regiao: municipios.regiao,
      })
      .from(municipios)
      .where(eq(municipios.codigoIbge, codigoIbge))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in pgObterMunicipioPorCodigo:', error);
    throw new Error('Não foi possível localizar o município solicitado.', { cause: error });
  }
}

export async function pgObterPopulacaoMunicipio(
  codigoIbge: string,
  anoDesejado: number,
): Promise<{ populacao: number; anoPopulacao: number; fonte: string } | null> {
  try {
    const todas = await db
      .select({
        populacao: populacaoAnual.populacao,
        anoPopulacao: populacaoAnual.ano,
        fonte: populacaoAnual.fonte,
      })
      .from(populacaoAnual)
      .where(eq(populacaoAnual.codigoIbge, codigoIbge));

    if (todas.length === 0) return null;
    const exata = todas.find((r) => r.anoPopulacao === anoDesejado);
    if (exata) return exata;

    todas.sort((a, b) => {
      const da = Math.abs(a.anoPopulacao - anoDesejado);
      const dbDiff = Math.abs(b.anoPopulacao - anoDesejado);
      return da !== dbDiff ? da - dbDiff : b.anoPopulacao - a.anoPopulacao;
    });
    return todas[0];
  } catch (error) {
    console.error('Database query failed in pgObterPopulacaoMunicipio:', error);
    throw new Error('Não foi possível consultar a população do município.', { cause: error });
  }
}

export async function pgUpsertPopulacoes(
  registros: Array<{ codigoIbge: string; ano: number; populacao: number; fonte: string }>,
  coletadoEm: string,
): Promise<void> {
  try {
    const rows = registros.map((r) => ({
      codigoIbge: r.codigoIbge,
      ano: r.ano,
      populacao: r.populacao,
      faixaPorte: classificarFaixaPorte(r.populacao).id,
      fonte: r.fonte,
      coletadoEm,
    }));

    for (let i = 0; i < rows.length; i += 500) {
      await db
        .insert(populacaoAnual)
        .values(rows.slice(i, i + 500))
        .onConflictDoUpdate({
          target: [populacaoAnual.codigoIbge, populacaoAnual.ano],
          set: {
            populacao: sql`excluded.populacao`,
            faixaPorte: sql`excluded.faixa_porte`,
            fonte: sql`excluded.fonte`,
            coletadoEm: sql`excluded.coletado_em`,
          },
        });
    }
  } catch (error) {
    console.error('Database query failed in pgUpsertPopulacoes:', error);
    throw new Error('Não foi possível atualizar os dados populacionais.', { cause: error });
  }
}

export async function pgObterColetaCache(codigoIbge: string, ano: number) {
  try {
    const rows = await db
      .select()
      .from(coletasCache)
      .where(and(eq(coletasCache.codigoIbge, codigoIbge), eq(coletasCache.ano, ano)))
      .limit(1);
    if (!rows[0]) return null;
    return {
      id: rows[0].id,
      codigo_ibge: rows[0].codigoIbge,
      ano: rows[0].ano,
      status: rows[0].status,
      origem: rows[0].origem as 'api' | 'offline_sample',
      mensagem: rows[0].mensagem,
      coletado_em: rows[0].coletadoEm,
      expira_em: rows[0].expiraEm,
    };
  } catch (error) {
    console.error('Database query failed in pgObterColetaCache:', error);
    throw new Error('Não foi possível consultar o histórico de cache.', { cause: error });
  }
}

export async function pgSalvarColetaETransferencias(params: {
  codigoIbge: string;
  ano: number;
  status: string;
  origem: 'api' | 'offline_sample';
  mensagem: string | null;
  coletadoEm: string;
  expiraEm: string;
  registros: TransferenciaRegistro[];
}): Promise<number> {
  try {
    const inserted = await db
      .insert(coletasCache)
      .values({
        codigoIbge: params.codigoIbge,
        ano: params.ano,
        status: params.status,
        origem: params.origem,
        mensagem: params.mensagem,
        coletadoEm: params.coletadoEm,
        expiraEm: params.expiraEm,
      })
      .onConflictDoUpdate({
        target: [coletasCache.codigoIbge, coletasCache.ano],
        set: {
          status: params.status,
          origem: params.origem,
          mensagem: params.mensagem,
          coletadoEm: params.coletadoEm,
          expiraEm: params.expiraEm,
        },
      })
      .returning({ id: coletasCache.id });

    const coletaId = inserted[0].id;

    await db.delete(transferenciasSaude).where(eq(transferenciasSaude.coletaId, coletaId));

    const transferRows = params.registros.map((r) => ({
      coletaId,
      codigoIbge: params.codigoIbge,
      ano: params.ano,
      mes: r.mes,
      tipoTransferencia: r.tipoTransferencia,
      codigoOrgao: r.codigoOrgao,
      nomeOrgao: r.nomeOrgao,
      codigoFuncao: r.codigoFuncao,
      nomeFuncao: r.nomeFuncao,
      codigoPrograma: r.codigoPrograma,
      nomePrograma: r.nomePrograma,
      codigoAcao: r.codigoAcao,
      nomeAcao: r.nomeAcao,
      favorecido: r.favorecido,
      valorCentavos: r.valorCentavos,
    }));

    for (let i = 0; i < transferRows.length; i += 250) {
      await db.insert(transferenciasSaude).values(transferRows.slice(i, i + 250));
    }

    return coletaId;
  } catch (error) {
    console.error('Database query failed in pgSalvarColetaETransferencias:', error);
    throw new Error('Não foi possível gravar as transferências no banco de dados.', { cause: error });
  }
}

export async function pgObterSerieMensal(codigoIbge: string, ano: number): Promise<SerieMensalItem[]> {
  try {
    const rows = await db
      .select({
        mes: transferenciasSaude.mes,
        valorCentavos: transferenciasSaude.valorCentavos,
      })
      .from(transferenciasSaude)
      .where(and(eq(transferenciasSaude.codigoIbge, codigoIbge), eq(transferenciasSaude.ano, ano)));

    const porMes = new Map<number, number>();
    for (const r of rows) {
      porMes.set(r.mes, (porMes.get(r.mes) ?? 0) + Number(r.valorCentavos));
    }

    return NOMES_MESES_PT.map((nomeMes, idx) => ({
      mes: idx + 1,
      nomeMes,
      valorCentavos: porMes.get(idx + 1) ?? 0,
    }));
  } catch (error) {
    console.error('Database query failed in pgObterSerieMensal:', error);
    throw new Error('Não foi possível calcular a série mensal.', { cause: error });
  }
}

export async function pgObterAgrupamento(
  codigoIbge: string,
  ano: number,
  tipo: 'programa' | 'acao',
  totalCentavos: number,
): Promise<AgrupamentoItem[]> {
  try {
    const rows = await db
      .select({
        codigoPrograma: transferenciasSaude.codigoPrograma,
        nomePrograma: transferenciasSaude.nomePrograma,
        codigoAcao: transferenciasSaude.codigoAcao,
        nomeAcao: transferenciasSaude.nomeAcao,
        valorCentavos: transferenciasSaude.valorCentavos,
      })
      .from(transferenciasSaude)
      .where(and(eq(transferenciasSaude.codigoIbge, codigoIbge), eq(transferenciasSaude.ano, ano)));

    const mapa = new Map<string, { codigo: string; nome: string; qtd: number; valor: number }>();
    for (const r of rows) {
      const codigo = tipo === 'programa' ? r.codigoPrograma : r.codigoAcao;
      const nome = tipo === 'programa' ? r.nomePrograma : r.nomeAcao;
      const chave = `${codigo}::${nome}`;
      const atual = mapa.get(chave) ?? { codigo, nome, qtd: 0, valor: 0 };
      atual.qtd += 1;
      atual.valor += Number(r.valorCentavos);
      mapa.set(chave, atual);
    }

    return Array.from(mapa.values())
      .sort((a, b) => (b.valor !== a.valor ? b.valor - a.valor : a.nome.localeCompare(b.nome)))
      .map((item) => ({
        codigo: item.codigo,
        nome: item.nome,
        tipo,
        quantidadeRegistros: item.qtd,
        valorCentavos: item.valor,
        percentualTotal: totalCentavos > 0 ? Number(((item.valor / totalCentavos) * 100).toFixed(2)) : 0,
      }));
  } catch (error) {
    console.error('Database query failed in pgObterAgrupamento:', error);
    throw new Error('Não foi possível agrupar os programas e ações.', { cause: error });
  }
}

export async function pgObterTendenciaHistorica(codigoIbge: string): Promise<TendenciaAnualItem[]> {
  try {
    const coletas = await db
      .select()
      .from(coletasCache)
      .where(eq(coletasCache.codigoIbge, codigoIbge))
      .orderBy(asc(coletasCache.ano));

    const transfers = await db
      .select({
        coletaId: transferenciasSaude.coletaId,
        valorCentavos: transferenciasSaude.valorCentavos,
      })
      .from(transferenciasSaude)
      .where(eq(transferenciasSaude.codigoIbge, codigoIbge));

    const somaPorColeta = new Map<number, number>();
    for (const t of transfers) {
      somaPorColeta.set(t.coletaId, (somaPorColeta.get(t.coletaId) ?? 0) + Number(t.valorCentavos));
    }

    const pops = await db
      .select({ ano: populacaoAnual.ano, populacao: populacaoAnual.populacao })
      .from(populacaoAnual)
      .where(eq(populacaoAnual.codigoIbge, codigoIbge));

    return coletas.map((c) => {
      const total = somaPorColeta.get(c.id) ?? 0;
      const popMatch = [...pops].sort((a, b) => Math.abs(a.ano - c.ano) - Math.abs(b.ano - c.ano))[0];
      const pop = popMatch ? popMatch.populacao : null;
      return {
        ano: c.ano,
        totalCentavos: total,
        populacao: pop,
        perCapitaCentavos: pop && pop > 0 ? Math.round(total / pop) : null,
        origem: c.origem as 'api' | 'offline_sample',
      };
    });
  } catch (error) {
    console.error('Database query failed in pgObterTendenciaHistorica:', error);
    throw new Error('Não foi possível consultar a tendência histórica.', { cause: error });
  }
}

export async function pgObterPerCapitasDaFaixa(faixaId: string, ano: number): Promise<number[]> {
  try {
    const coletas = await db
      .select({ id: coletasCache.id, codigoIbge: coletasCache.codigoIbge })
      .from(coletasCache)
      .where(eq(coletasCache.ano, ano));

    if (coletas.length === 0) return [];

    const transfers = await db
      .select({
        coletaId: transferenciasSaude.coletaId,
        valorCentavos: transferenciasSaude.valorCentavos,
      })
      .from(transferenciasSaude)
      .where(eq(transferenciasSaude.ano, ano));

    const somaPorColeta = new Map<number, number>();
    for (const t of transfers) {
      somaPorColeta.set(t.coletaId, (somaPorColeta.get(t.coletaId) ?? 0) + Number(t.valorCentavos));
    }

    const popsFaixa = await db
      .select({
        codigoIbge: populacaoAnual.codigoIbge,
        ano: populacaoAnual.ano,
        populacao: populacaoAnual.populacao,
        faixaPorte: populacaoAnual.faixaPorte,
      })
      .from(populacaoAnual)
      .where(eq(populacaoAnual.faixaPorte, faixaId));

    const popMap = new Map<string, { ano: number; populacao: number }>();
    for (const p of popsFaixa) {
      const prev = popMap.get(p.codigoIbge);
      if (!prev || Math.abs(p.ano - ano) < Math.abs(prev.ano - ano)) {
        popMap.set(p.codigoIbge, { ano: p.ano, populacao: p.populacao });
      }
    }

    const resultado: number[] = [];
    for (const c of coletas) {
      const pop = popMap.get(c.codigoIbge);
      const total = somaPorColeta.get(c.id) ?? 0;
      if (pop && pop.populacao > 0 && total > 0) {
        resultado.push(Math.round(total / pop.populacao));
      }
    }
    return resultado;
  } catch (error) {
    console.error('Database query failed in pgObterPerCapitasDaFaixa:', error);
    throw new Error('Não foi possível calcular a mediana da faixa populacional.', { cause: error });
  }
}

export async function pgObterResumoFaixasNoBanco(
  ano: number,
): Promise<Array<{ faixaId: string; municipiosEmCache: number }>> {
  try {
    const coletas = await db
      .select({ codigoIbge: coletasCache.codigoIbge })
      .from(coletasCache)
      .where(eq(coletasCache.ano, ano));

    if (coletas.length === 0) return [];

    const pops = await db
      .select({
        codigoIbge: populacaoAnual.codigoIbge,
        ano: populacaoAnual.ano,
        faixaPorte: populacaoAnual.faixaPorte,
      })
      .from(populacaoAnual);

    const faixaPorMun = new Map<string, { ano: number; faixa: string }>();
    for (const p of pops) {
      const prev = faixaPorMun.get(p.codigoIbge);
      if (!prev || Math.abs(p.ano - ano) < Math.abs(prev.ano - ano)) {
        faixaPorMun.set(p.codigoIbge, { ano: p.ano, faixa: p.faixaPorte });
      }
    }

    const contagem = new Map<string, number>();
    for (const c of coletas) {
      const f = faixaPorMun.get(c.codigoIbge)?.faixa;
      if (f) {
        contagem.set(f, (contagem.get(f) ?? 0) + 1);
      }
    }

    return Array.from(contagem.entries()).map(([faixaId, municipiosEmCache]) => ({
      faixaId,
      municipiosEmCache,
    }));
  } catch (error) {
    console.error('Database query failed in pgObterResumoFaixasNoBanco:', error);
    throw new Error('Não foi possível consultar o resumo por faixa populacional.', { cause: error });
  }
}
