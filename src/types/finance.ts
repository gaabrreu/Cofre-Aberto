export type FaixaPorteId =
  | 'ate_20k'
  | '20k_50k'
  | '50k_100k'
  | '100k_500k'
  | 'acima_500k';

export interface FaixaPorteInfo {
  id: FaixaPorteId;
  rotulo: string;
  descricao: string;
  min: number;
  max: number | null;
}

export interface MunicipioResumo {
  codigoIbge: string;
  nome: string;
  uf: string;
  regiao: string;
}

export interface SerieMensalItem {
  mes: number;
  nomeMes: string;
  valorCentavos: number;
}

export interface AgrupamentoItem {
  codigo: string;
  nome: string;
  tipo: 'programa' | 'acao';
  quantidadeRegistros: number;
  valorCentavos: number;
  percentualTotal: number;
}

export interface TendenciaAnualItem {
  ano: number;
  totalCentavos: number;
  populacao: number | null;
  perCapitaCentavos: number | null;
  origem: 'api' | 'offline_sample';
}

export interface ComparacaoMediana {
  faixa: FaixaPorteInfo;
  quantidadeMunicipiosNaFaixa: number;
  medianaPerCapitaCentavos: number | null;
  diferencaPercentual: number | null;
  posicaoTexto: 'acima' | 'abaixo' | 'na_mediana' | 'indisponivel';
  descricaoAcessivel: string;
}

export interface PainelMunicipioResposta {
  municipio: MunicipioResumo;
  ano: number;
  populacao: number | null;
  anoPopulacao: number | null;
  fontePopulacao: string;
  totalCentavos: number;
  perCapitaCentavos: number | null;
  comparacao: ComparacaoMediana | null;
  serieMensal: SerieMensalItem[];
  porPrograma: AgrupamentoItem[];
  porAcao: AgrupamentoItem[];
  tendenciaAnual: TendenciaAnualItem[];
  fonteDados: string;
  atualizadoEm: string;
  modoOffline: boolean;
  avisoCache?: string;
}
