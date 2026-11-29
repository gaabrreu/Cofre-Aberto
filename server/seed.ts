import fs from 'node:fs';
import path from 'node:path';
import type { MunicipioResumo } from '../src/types/finance.ts';
import {
  contarMunicipios,
  getDb,
  obterColetaCache,
  salvarColetaETransferencias,
  upsertMunicipios,
  upsertPopulacoes,
  type TransferenciaRegistro,
} from './db.ts';

interface IbgeMunicipiosArquivo {
  fonte: string;
  atualizado_em: string;
  municipios: Array<{
    codigo_ibge: string;
    nome: string;
    uf: string;
    regiao: string;
  }>;
}

interface IbgePopulacaoArquivo {
  fonte: string;
  atualizado_em: string;
  populacao: Record<string, Record<string, number>>;
}

interface TransferenciasSampleArquivo {
  dataReferencia: string;
  fonte: string;
  programasReferencia: Array<{
    codigoPrograma: string;
    nomePrograma: string;
    codigoAcao: string;
    nomeAcao: string;
    tipoTransferencia: string;
  }>;
  municipios: Array<{
    codigoIbge: string;
    nome: string;
    uf: string;
    anos: Record<string, number>;
  }>;
}

const PESOS_MENSAIS = [0.072, 0.078, 0.084, 0.081, 0.085, 0.088, 0.083, 0.086, 0.082, 0.084, 0.081, 0.096];
const PESOS_PROGRAMAS = [0.42, 0.34, 0.09, 0.08, 0.07];

export function construirRegistrosOfflineParaMunicipio(
  codigoIbge: string,
  nomeMunicipio: string,
  ano: number,
  populacaoEstimada: number | null,
): { registros: TransferenciaRegistro[]; dataReferencia: string; ehMunicipioAmostra: boolean } {
  const realPath = path.resolve(process.cwd(), 'data/captura-real-amostras.json');
  if (fs.existsSync(realPath)) {
    const realFile = JSON.parse(fs.readFileSync(realPath, 'utf-8')) as {
      dataReferencia: string;
      capturas?: Record<string, { dataCaptura?: string; registros: TransferenciaRegistro[] }>;
    };
    const captura = realFile.capturas?.[`${codigoIbge}-${ano}`];
    if (captura && Array.isArray(captura.registros) && captura.registros.length > 0) {
      return {
        registros: captura.registros,
        dataReferencia: captura.dataCaptura || realFile.dataReferencia,
        ehMunicipioAmostra: true,
      };
    }
  }

  const samplePath = path.resolve(process.cwd(), 'data/transferencias-sample.json');
  const sample = JSON.parse(fs.readFileSync(samplePath, 'utf-8')) as TransferenciasSampleArquivo;

  const munSample = sample.municipios.find((m) => m.codigoIbge === codigoIbge);
  let totalAnualCentavos: number | null = null;
  let ehMunicipioAmostra = false;

  if (munSample) {
    ehMunicipioAmostra = true;
    const anosDisponiveis = Object.keys(munSample.anos).map(Number).sort((a, b) => a - b);
    const exato = munSample.anos[String(ano)];
    if (typeof exato === 'number') {
      totalAnualCentavos = exato;
    } else if (anosDisponiveis.length > 0) {
      const anoBase = anosDisponiveis[anosDisponiveis.length - 1];
      const fator = 1 + (ano - anoBase) * 0.05;
      totalAnualCentavos = Math.max(1000000, Math.round(munSample.anos[String(anoBase)] * fator));
    }
  }

  // Caso seja outro município consultado em modo offline, estima pela média estrutural de referência (~R$ 245/hab)
  if (totalAnualCentavos === null) {
    const pop = populacaoEstimada && populacaoEstimada > 0 ? populacaoEstimada : 25000;
    const fatorAno = 1 + (ano - 2024) * 0.055;
    totalAnualCentavos = Math.round(pop * 24500 * Math.max(0.8, fatorAno));
  }

  const registros: TransferenciaRegistro[] = [];
  let acumulado = 0;

  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const mes = mIdx + 1;
    const pesoMes = PESOS_MENSAIS[mIdx];

    for (let pIdx = 0; pIdx < sample.programasReferencia.length; pIdx++) {
      const prog = sample.programasReferencia[pIdx];
      const pesoProg = PESOS_PROGRAMAS[pIdx];
      const ehUltimo = mIdx === 11 && pIdx === sample.programasReferencia.length - 1;
      const valorCentavos = ehUltimo
        ? Math.max(0, totalAnualCentavos - acumulado)
        : Math.round(totalAnualCentavos * pesoMes * pesoProg);

      acumulado += valorCentavos;

      registros.push({
        mes,
        tipoTransferencia: prog.tipoTransferencia,
        codigoOrgao: '36000',
        nomeOrgao: 'Ministério da Saúde',
        codigoFuncao: '10',
        nomeFuncao: 'Saúde',
        codigoPrograma: prog.codigoPrograma,
        nomePrograma: prog.nomePrograma,
        codigoAcao: prog.codigoAcao,
        nomeAcao: prog.nomeAcao,
        favorecido: `Fundo Municipal de Saúde de ${nomeMunicipio}`,
        valorCentavos,
      });
    }
  }

  return {
    registros,
    dataReferencia: sample.dataReferencia,
    ehMunicipioAmostra,
  };
}

export function executarSeedInicial(forcar = false): void {
  getDb();
  const existentes = contarMunicipios();
  if (existentes > 0 && !forcar) {
    return;
  }

  const munPath = path.resolve(process.cwd(), 'data/ibge-municipios.json');
  const popPath = path.resolve(process.cwd(), 'data/ibge-populacao.json');
  const samplePath = path.resolve(process.cwd(), 'data/transferencias-sample.json');

  const munData = JSON.parse(fs.readFileSync(munPath, 'utf-8')) as IbgeMunicipiosArquivo;
  const municipios: MunicipioResumo[] = munData.municipios.map((m) => ({
    codigoIbge: m.codigo_ibge,
    nome: m.nome,
    uf: m.uf,
    regiao: m.regiao,
  }));
  upsertMunicipios(municipios, munData.atualizado_em);

  const popData = JSON.parse(fs.readFileSync(popPath, 'utf-8')) as IbgePopulacaoArquivo;
  const registrosPop: Array<{ codigoIbge: string; ano: number; populacao: number; fonte: string }> = [];
  for (const [codigoIbge, anos] of Object.entries(popData.populacao)) {
    for (const [anoStr, pop] of Object.entries(anos)) {
      const ano = Number(anoStr);
      registrosPop.push({
        codigoIbge,
        ano,
        populacao: Number(pop),
        fonte: ano === 2022 ? 'IBGE Censo Demográfico 2022 (Agregado 4714)' : `IBGE Estimativa (${ano})`,
      });
    }
  }
  upsertPopulacoes(registrosPop, popData.atualizado_em);

  const sample = JSON.parse(fs.readFileSync(samplePath, 'utf-8')) as TransferenciasSampleArquivo;
  const agoraIso = `${sample.dataReferencia}T12:00:00.000Z`;
  // Cache offline expira imediatamente quando houver chave real configurada, mas mantém histórico para tendências e mediana
  const expiraIso = new Date(Date.now() - 1000).toISOString();

  for (const mun of sample.municipios) {
    for (const anoStr of Object.keys(mun.anos)) {
      const ano = Number(anoStr);
      const existente = obterColetaCache(mun.codigoIbge, ano);
      if (existente && existente.origem === 'api') continue;

      const { registros } = construirRegistrosOfflineParaMunicipio(mun.codigoIbge, mun.nome, ano, null);
      salvarColetaETransferencias({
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
}

// Permite executar diretamente via `node server/seed.ts` / `npm run db:seed`
const executadoDiretamente = process.argv[1]?.endsWith('seed.ts');
if (executadoDiretamente) {
  executarSeedInicial(true);
  console.log(`Seed concluído com sucesso. Total de municípios no SQLite: ${contarMunicipios()}`);
}
