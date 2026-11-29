import type { MunicipioResumo } from '../src/types/finance.ts';
import { parseValorBRLToCentavos } from '../src/utils/healthFinance.ts';
import type { TransferenciaRegistro } from './db.ts';

const PORTAL_BASE_URL = 'https://api.portaldatransparencia.gov.br/api-de-dados';
const IBGE_LOCALIDADES_URL = 'https://servicodados.ibge.gov.br/api/v1/localidades/municipios?orderBy=nome';

export class ApiTransparenciaErro extends Error {
  status: number;
  codigo: 'MISSING_KEY' | 'UNAUTHORIZED' | 'RATE_LIMIT' | 'UPSTREAM_ERROR';

  constructor(
    message: string,
    status: number,
    codigo: 'MISSING_KEY' | 'UNAUTHORIZED' | 'RATE_LIMIT' | 'UPSTREAM_ERROR',
  ) {
    super(message);
    this.status = status;
    this.codigo = codigo;
  }
}

interface IbgeLocalidadeRaw {
  id: number;
  nome: string;
  microrregiao?: {
    mesorregiao?: {
      UF?: {
        sigla?: string;
        regiao?: { nome?: string };
      };
    };
  };
  'regiao-imediata'?: {
    'regiao-intermediaria'?: {
      UF?: {
        sigla?: string;
        regiao?: { nome?: string };
      };
    };
  };
}

export async function buscarMunicipiosIbgeAoVivo(): Promise<MunicipioResumo[]> {
  const res = await fetch(IBGE_LOCALIDADES_URL, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`IBGE Localidades retornou HTTP ${res.status}`);
  }
  const raw = (await res.json()) as IbgeLocalidadeRaw[];
  return raw
    .map((m) => ({
      codigoIbge: String(m.id),
      nome: m.nome,
      uf: m.microrregiao?.mesorregiao?.UF?.sigla || m['regiao-imediata']?.['regiao-intermediaria']?.UF?.sigla || '',
      regiao:
        m.microrregiao?.mesorregiao?.UF?.regiao?.nome ||
        m['regiao-imediata']?.['regiao-intermediaria']?.UF?.regiao?.nome ||
        '',
    }))
    .filter((m) => /^\d{7}$/.test(m.codigoIbge) && Boolean(m.uf));
}

export async function buscarPopulacaoIbgeAoVivo(
  ano: number,
): Promise<{ anoEfetivo: number; fonte: string; mapa: Map<string, number> }> {
  // No IBGE Agregados, 2022 vem do Censo Demográfico (agregado 4714, variável 93).
  // Os demais anos recentes (2019-2021, 2024-2026) vêm de Estimativas (agregado 6579, variável 9324).
  // Para 2023 (não publicado no 6579), utiliza-se Censo 2022 como referência oficial mais próxima.
  let agregado = 6579;
  let variavel = 9324;
  let anoEfetivo = ano;
  let fonte = `IBGE Agregados 6579 (${ano})`;

  if (ano === 2022 || ano === 2023) {
    agregado = 4714;
    variavel = 93;
    anoEfetivo = 2022;
    fonte = 'IBGE Censo Demográfico 2022 (Agregado 4714)';
  }

  const url = `https://servicodados.ibge.gov.br/api/v3/agregados/${agregado}/periodos/${anoEfetivo}/variaveis/${variavel}?localidades=N6[all]`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`IBGE Agregados ${agregado} retornou HTTP ${res.status}`);
  }

  const json = (await res.json()) as Array<{
    resultados?: Array<{
      series?: Array<{
        localidade?: { id?: string };
        serie?: Record<string, string>;
      }>;
    }>;
  }>;

  const mapa = new Map<string, number>();
  const series = json?.[0]?.resultados?.[0]?.series || [];
  for (const item of series) {
    const id = String(item.localidade?.id || '');
    const pop = Number(item.serie?.[String(anoEfetivo)] || 0);
    if (/^\d{7}$/.test(id) && Number.isFinite(pop) && pop > 0) {
      mapa.set(id, Math.round(pop));
    }
  }

  return { anoEfetivo, fonte, mapa };
}

interface TransferenciaDtoRaw {
  mesAno?: number;
  tipoTransferencia?: string;
  orgao?: { codigo?: string; descricao?: string };
  favorecido?: { codigo?: string; descricao?: string };
  funcao?: { codigo?: string; descricao?: string };
  programa?: { codigo?: string; descricao?: string };
  acao?: { codigo?: string; descricao?: string };
  valor?: string | number;
}

function aguardar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Consulta /api-de-dados/despesas/transferencias para os 12 meses do ano informado,
 * mantendo a chave PORTAL_TRANSPARENCIA_KEY estritamente no servidor e filtrando Função 10 (Saúde).
 */
export async function buscarTransferenciasSaudePortal(
  codigoIbge: string,
  ano: number,
): Promise<TransferenciaRegistro[]> {
  const apiKey = process.env.PORTAL_TRANSPARENCIA_KEY?.trim();
  if (!apiKey) {
    throw new ApiTransparenciaErro(
      'Chave PORTAL_TRANSPARENCIA_KEY não configurada no servidor.',
      401,
      'MISSING_KEY',
    );
  }

  const registros: TransferenciaRegistro[] = [];
  const maxPaginasPorMes = 20;

  const consultarMes = async (mes: number): Promise<TransferenciaRegistro[]> => {
    const doMes: TransferenciaRegistro[] = [];
    const mesAno = `${ano}${String(mes).padStart(2, '0')}`;
    let pagina = 1;

    while (pagina <= maxPaginasPorMes) {
      const url = new URL(`${PORTAL_BASE_URL}/despesas/transferencias`);
      url.searchParams.set('mesAno', mesAno);
      url.searchParams.set('codigoIbge', codigoIbge);
      url.searchParams.set('pagina', String(pagina));

      let res = await fetch(url, {
        headers: {
          'chave-api-dados': apiKey,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(15000),
      });

      // Pequeno backoff único em caso de 429 antes de abortar com mensagem amigável
      if (res.status === 429) {
        await aguardar(1200);
        res = await fetch(url, {
          headers: {
            'chave-api-dados': apiKey,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(15000),
        });
      }

      if (res.status === 401 || res.status === 403) {
        throw new ApiTransparenciaErro(
          'Chave da API do Portal da Transparência recusada ou sem permissão.',
          res.status,
          'UNAUTHORIZED',
        );
      }

      if (res.status === 429) {
        throw new ApiTransparenciaErro(
          'Limite de requisições da API do Portal da Transparência atingido. Tente novamente em cerca de 1 minuto.',
          429,
          'RATE_LIMIT',
        );
      }

      if (!res.ok) {
        throw new ApiTransparenciaErro(
          `Portal da Transparência retornou status ${res.status}.`,
          res.status,
          'UPSTREAM_ERROR',
        );
      }

      const itens = (await res.json()) as TransferenciaDtoRaw[];
      if (!Array.isArray(itens) || itens.length === 0) {
        break;
      }

      for (const item of itens) {
        const codigoFuncao = String(item.funcao?.codigo || '').trim();
        const nomeFuncao = String(item.funcao?.descricao || '').trim();
        // Função 10 corresponde à Saúde na classificação funcional do Orçamento Federal
        const ehSaude =
          codigoFuncao === '10' ||
          nomeFuncao.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === 'saude';

        if (!ehSaude) continue;

        const valorCentavos = parseValorBRLToCentavos(item.valor);
        if (valorCentavos <= 0) continue;

        doMes.push({
          mes,
          tipoTransferencia: String(item.tipoTransferencia || 'Transferência Federal').trim(),
          codigoOrgao: String(item.orgao?.codigo || '36000').trim(),
          nomeOrgao: String(item.orgao?.descricao || 'Ministério da Saúde').trim(),
          codigoFuncao: codigoFuncao || '10',
          nomeFuncao: nomeFuncao || 'Saúde',
          codigoPrograma: String(item.programa?.codigo || '0000').trim(),
          nomePrograma: String(item.programa?.descricao || 'Programa não informado').trim(),
          codigoAcao: String(item.acao?.codigo || '0000').trim(),
          nomeAcao: String(item.acao?.descricao || 'Ação não informada').trim(),
          favorecido: String(item.favorecido?.descricao || 'Fundo Municipal de Saúde').trim(),
          valorCentavos,
        });
      }

      // A API retorna blocos de 15 registros por página; página menor indica última página
      if (itens.length < 15) {
        break;
      }
      pagina += 1;
      await aguardar(120);
    }

    return doMes;
  };

  // Executa em lotes de 3 meses por vez para reduzir latência mantendo margem segura abaixo de 400 req/min
  for (let inicio = 1; inicio <= 12; inicio += 3) {
    const lote = [inicio, inicio + 1, inicio + 2].filter((m) => m <= 12);
    const resultados = await Promise.all(lote.map((m) => consultarMes(m)));
    for (const r of resultados) {
      registros.push(...r);
    }
  }

  return registros;
}
