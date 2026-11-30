import { ArrowDownRight, ArrowUpRight, Info, Minus } from 'lucide-react';
import type { PainelMunicipioResposta } from '../types/finance';
import {
  FAIXAS_PORTE,
  formatarBRL,
  formatarNumeroInteiro,
} from '../utils/healthFinance';

interface SummarySectionProps {
  dados: PainelMunicipioResposta;
}

export function SummarySection({ dados }: SummarySectionProps) {
  const { municipio, ano, populacao, anoPopulacao, totalCentavos, perCapitaCentavos, comparacao } = dados;

  const renderIconeComparacao = () => {
    if (!comparacao) return null;
    if (comparacao.posicaoTexto === 'acima') {
      return <ArrowUpRight aria-hidden="true" className="w-4 h-4 text-teal-800 shrink-0" />;
    }
    if (comparacao.posicaoTexto === 'abaixo') {
      return <ArrowDownRight aria-hidden="true" className="w-4 h-4 text-slate-700 shrink-0" />;
    }
    return <Minus aria-hidden="true" className="w-4 h-4 text-slate-700 shrink-0" />;
  };

  const rotuloPosicao = () => {
    if (!comparacao || comparacao.posicaoTexto === 'indisponivel') {
      return 'Amostra comparativa em formação';
    }
    const diff = comparacao.diferencaPercentual ?? 0;
    const absStr = Math.abs(diff).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    if (comparacao.posicaoTexto === 'acima') return `${absStr}% acima da mediana do porte`;
    if (comparacao.posicaoTexto === 'abaixo') return `${absStr}% abaixo da mediana do porte`;
    return 'Próximo à mediana do porte';
  };

  return (
    <section aria-labelledby="titulo-resumo" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
        <div>
          <h2 id="titulo-resumo" className="text-2xl font-bold text-slate-900">
            {municipio.nome} ({municipio.uf}) — {ano}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Código IBGE <span className="font-mono-num">{municipio.codigoIbge}</span>
            <span aria-hidden="true"> · </span>
            Região {municipio.regiao}
            <span aria-hidden="true"> · </span>
            População:{' '}
            <span className="font-mono-num font-medium text-slate-800">
              {populacao ? `${formatarNumeroInteiro(populacao)} hab.` : 'Não disponível'}
            </span>
            {anoPopulacao && anoPopulacao !== ano ? ` (referência ${anoPopulacao})` : ''}
          </p>
        </div>
      </div>

      {/* Grade de 3 KPIs principais sem cartões aninhados (empilhada no mobile e tablet) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="min-w-0 p-5 sm:p-6">
          <p className="text-sm font-medium text-slate-600">Total recebido no ano (Saúde)</p>
          <p className="mt-2 text-2xl lg:text-xl xl:text-2xl font-bold text-slate-900 font-mono-num tracking-tight">
            {formatarBRL(totalCentavos)}
          </p>
          <p className="mt-2 text-xs text-slate-600">
            Soma dos repasses federais registrados na Função 10 (Saúde) de janeiro a dezembro de {ano}.
          </p>
        </div>

        <div className="min-w-0 p-5 sm:p-6">
          <p className="text-sm font-medium text-slate-600">Valor por habitante</p>
          <p className="mt-2 text-2xl lg:text-xl xl:text-2xl font-bold text-teal-900 font-mono-num tracking-tight">
            {perCapitaCentavos !== null ? `${formatarBRL(perCapitaCentavos)}/hab.` : 'Indisponível'}
          </p>
          <p className="mt-2 text-xs text-slate-600">
            Calculado dividindo o total recebido pela população oficial ({dados.fontePopulacao}).
          </p>
        </div>

        <div className="min-w-0 p-5 sm:p-6">
          <p className="text-sm font-medium text-slate-600">Mediana do mesmo porte populacional</p>
          <p className="mt-2 text-2xl lg:text-xl xl:text-2xl font-bold text-slate-900 font-mono-num tracking-tight">
            {comparacao?.medianaPerCapitaCentavos !== null && comparacao?.medianaPerCapitaCentavos !== undefined
              ? `${formatarBRL(comparacao.medianaPerCapitaCentavos)}/hab.`
              : 'Indisponível'}
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-slate-800">
            {renderIconeComparacao()}
            <span>{rotuloPosicao()}</span>
          </div>
          {comparacao && (
            <p className="mt-1 text-xs text-slate-600">{comparacao.descricaoAcessivel}</p>
          )}
        </div>
      </div>

      {/* Definição transparente das faixas de porte populacional na tela */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Faixas de porte populacional para comparação
            </h3>
            <p className="text-xs text-slate-600 mt-0.5 flex items-start gap-1.5">
              <Info aria-hidden="true" className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
              <span>
                Diferenças entre municípios refletem perfil epidemiológico, hospitais regionais de referência e adesão a programas federais — nunca indicam irregularidade isoladamente.
              </span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3" role="list" aria-label="Faixas de porte populacional">
          {FAIXAS_PORTE.map((faixa) => {
            const selecionada = comparacao?.faixa.id === faixa.id;
            return (
              <div
                key={faixa.id}
                role="listitem"
                aria-current={selecionada ? 'true' : undefined}
                className={`rounded-lg p-3.5 border transition-colors ${
                  selecionada
                    ? 'border-teal-700 bg-teal-50/70'
                    : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <div className="space-y-1">
                  <span className={`block text-sm font-semibold ${selecionada ? 'text-teal-900' : 'text-slate-900'}`}>
                    {faixa.rotulo}
                  </span>
                  <p className="text-xs text-slate-600">{faixa.descricao}</p>
                  {selecionada && (
                    <p className="pt-1 text-xs font-semibold text-teal-800">
                      Faixa do município selecionado
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
