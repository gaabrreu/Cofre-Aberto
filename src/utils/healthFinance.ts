import type {
  AgrupamentoItem,
  ComparacaoMediana,
  FaixaPorteId,
  FaixaPorteInfo,
} from '../types/finance';

export const FAIXAS_PORTE: FaixaPorteInfo[] = [
  {
    id: 'ate_20k',
    rotulo: 'Até 20 mil hab.',
    descricao: 'Municípios de pequeno porte I (até 20.000 habitantes)',
    min: 0,
    max: 20000,
  },
  {
    id: '20k_50k',
    rotulo: '20 mil a 50 mil hab.',
    descricao: 'Municípios de pequeno porte II (20.001 a 50.000 habitantes)',
    min: 20001,
    max: 50000,
  },
  {
    id: '50k_100k',
    rotulo: '50 mil a 100 mil hab.',
    descricao: 'Municípios de médio porte (50.001 a 100.000 habitantes)',
    min: 50001,
    max: 100000,
  },
  {
    id: '100k_500k',
    rotulo: '100 mil a 500 mil hab.',
    descricao: 'Municípios de grande porte (100.001 a 500.000 habitantes)',
    min: 100001,
    max: 500000,
  },
  {
    id: 'acima_500k',
    rotulo: 'Acima de 500 mil hab.',
    descricao: 'Metrópoles e grandes centros (acima de 500.000 habitantes)',
    min: 500001,
    max: null,
  },
];

export const NOMES_MESES_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

export function classificarFaixaPorte(populacao: number): FaixaPorteInfo {
  const pop = Math.max(0, Math.round(populacao));
  for (const faixa of FAIXAS_PORTE) {
    if (faixa.max === null || pop <= faixa.max) {
      return faixa;
    }
  }
  return FAIXAS_PORTE[FAIXAS_PORTE.length - 1];
}

export function obterFaixaPorId(id: FaixaPorteId): FaixaPorteInfo {
  return FAIXAS_PORTE.find((f) => f.id === id) ?? FAIXAS_PORTE[0];
}

/**
 * Converte strings monetárias do Portal da Transparência ("1.234.567,89" ou "1234567.89")
 * ou números para centavos inteiros, evitando imprecisão de ponto flutuante.
 */
export function parseValorBRLToCentavos(valorBruto: string | number | null | undefined): number {
  if (typeof valorBruto === 'number') {
    if (!Number.isFinite(valorBruto)) return 0;
    return Math.round(valorBruto * 100);
  }
  if (!valorBruto || typeof valorBruto !== 'string') return 0;

  const limpo = valorBruto.replace(/R\$\s?/gi, '').trim();
  if (!limpo) return 0;

  // Formato brasileiro com vírgula decimal: "1.234.567,89"
  if (limpo.includes(',')) {
    const normalizado = limpo.replace(/\./g, '').replace(',', '.');
    const num = Number(normalizado);
    return Number.isFinite(num) ? Math.round(num * 100) : 0;
  }

  // Formato com ponto decimal simples: "1234567.89"
  const num = Number(limpo);
  return Number.isFinite(num) ? Math.round(num * 100) : 0;
}

export function formatarBRL(centavos: number): string {
  const reais = centavos / 100;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(reais);
}

export function formatarNumeroInteiro(valor: number): string {
  return new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 0,
  }).format(Math.round(valor));
}

export function calcularPerCapitaCentavos(totalCentavos: number, populacao: number | null): number | null {
  if (!populacao || populacao <= 0) return null;
  return Math.round(totalCentavos / populacao);
}

export function calcularMediana(valores: number[]): number | null {
  const validos = valores.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (validos.length === 0) return null;
  const meio = Math.floor(validos.length / 2);
  if (validos.length % 2 === 1) {
    return validos[meio];
  }
  return Math.round((validos[meio - 1] + validos[meio]) / 2);
}

/**
 * Compara o valor por habitante com a mediana de municípios do mesmo porte.
 * Regra de negócio: comparação estritamente descritiva — nunca sugere irregularidade.
 */
export function compararComMediana(
  perCapitaCentavos: number | null,
  faixa: FaixaPorteInfo,
  valoresFaixaPerCapitaCentavos: number[],
): ComparacaoMediana {
  const mediana = calcularMediana(valoresFaixaPerCapitaCentavos);
  const qtd = valoresFaixaPerCapitaCentavos.length;

  if (perCapitaCentavos === null || mediana === null || mediana <= 0 || qtd < 2) {
    return {
      faixa,
      quantidadeMunicipiosNaFaixa: qtd,
      medianaPerCapitaCentavos: mediana,
      diferencaPercentual: null,
      posicaoTexto: 'indisponivel',
      descricaoAcessivel:
        'Ainda não há municípios suficientes em cache nesta faixa populacional para calcular a mediana comparativa.',
    };
  }

  const diffPct = Number((((perCapitaCentavos - mediana) / mediana) * 100).toFixed(1));
  let posicaoTexto: ComparacaoMediana['posicaoTexto'] = 'na_mediana';
  if (diffPct > 2) posicaoTexto = 'acima';
  else if (diffPct < -2) posicaoTexto = 'abaixo';

  const absPct = Math.abs(diffPct).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  let descricaoAcessivel = '';
  if (posicaoTexto === 'acima') {
    descricaoAcessivel = `O repasse por habitante está ${absPct}% acima da mediana calculada entre ${qtd} municípios na faixa "${faixa.rotulo}" (${formatarBRL(mediana)}/hab.).`;
  } else if (posicaoTexto === 'abaixo') {
    descricaoAcessivel = `O repasse por habitante está ${absPct}% abaixo da mediana calculada entre ${qtd} municípios na faixa "${faixa.rotulo}" (${formatarBRL(mediana)}/hab.).`;
  } else {
    descricaoAcessivel = `O repasse por habitante está próximo da mediana calculada entre ${qtd} municípios na faixa "${faixa.rotulo}" (${formatarBRL(mediana)}/hab.).`;
  }

  return {
    faixa,
    quantidadeMunicipiosNaFaixa: qtd,
    medianaPerCapitaCentavos: mediana,
    diferencaPercentual: diffPct,
    posicaoTexto,
    descricaoAcessivel,
  };
}

function escaparCelulaCsv(valor: string): string {
  // Previne formula injection em planilhas caso texto comece com =, +, - ou @
  const seguro = /^[=+\-@]/.test(valor) ? `'${valor}` : valor;
  if (/[;"\n\r]/.test(seguro)) {
    return `"${seguro.replace(/"/g, '""')}"`;
  }
  return seguro;
}

export function gerarCsvTransferencias(params: {
  municipioNome: string;
  uf: string;
  codigoIbge: string;
  ano: number;
  agrupamento: 'programa' | 'acao';
  itens: AgrupamentoItem[];
  totalCentavos: number;
  fonteDados: string;
}): string {
  const rotuloTipo = params.agrupamento === 'programa' ? 'Programa' : 'Ação';
  const cabecalho = [
    'Município',
    'UF',
    'Código IBGE',
    'Ano',
    'Agrupamento',
    'Código',
    rotuloTipo,
    'Registros',
    'Valor (R$)',
    'Participação (%)',
  ].join(';');

  const linhas = params.itens.map((item) => {
    const reaisDecimal = (item.valorCentavos / 100).toFixed(2).replace('.', ',');
    const pctDecimal = item.percentualTotal.toFixed(2).replace('.', ',');
    return [
      escaparCelulaCsv(params.municipioNome),
      escaparCelulaCsv(params.uf),
      escaparCelulaCsv(params.codigoIbge),
      String(params.ano),
      rotuloTipo,
      escaparCelulaCsv(item.codigo),
      escaparCelulaCsv(item.nome),
      String(item.quantidadeRegistros),
      reaisDecimal,
      pctDecimal,
    ].join(';');
  });

  const totalDecimal = (params.totalCentavos / 100).toFixed(2).replace('.', ',');
  linhas.push(
    [
      escaparCelulaCsv(params.municipioNome),
      escaparCelulaCsv(params.uf),
      escaparCelulaCsv(params.codigoIbge),
      String(params.ano),
      rotuloTipo,
      'TOTAL',
      'Total geral filtrado (Função 10 - Saúde)',
      String(params.itens.reduce((acc, i) => acc + i.quantidadeRegistros, 0)),
      totalDecimal,
      '100,00',
    ].join(';'),
  );

  // BOM UTF-8 para compatibilidade com Excel em pt-BR
  return `\uFEFF${cabecalho}\n${linhas.join('\n')}\n`;
}

export function formatarDataPtBr(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(d);
}
