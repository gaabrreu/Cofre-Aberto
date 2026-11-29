import { useState } from 'react';
import { Table } from 'lucide-react';
import type { TendenciaAnualItem } from '../types/finance';
import { formatarBRL } from '../utils/healthFinance';

interface TrendChartProps {
  tendencia: TendenciaAnualItem[];
  municipioNome: string;
}

export function TrendChart({ tendencia, municipioNome }: TrendChartProps) {
  const [mostrarTabela, setMostrarTabela] = useState(false);

  const anos = tendencia;
  const maxValor = Math.max(1, ...anos.map((a) => a.totalCentavos));

  return (
    <section
      aria-labelledby="titulo-tendencia"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div className="min-w-0">
          <h3 id="titulo-tendencia" className="text-lg font-semibold text-slate-900">
            Histórico anual consultado
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Anos já consultados e armazenados para {municipioNome}.
          </p>
        </div>

        <button
          type="button"
          aria-pressed={mostrarTabela}
          onClick={() => setMostrarTabela((v) => !v)}
          className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-800 whitespace-nowrap shrink-0"
        >
          <Table aria-hidden="true" className="w-4 h-4" />
          <span>{mostrarTabela ? 'Ver gráfico de tendência' : 'Ver alternativa em tabela'}</span>
        </button>
      </div>

      {anos.length === 0 ? (
        <p className="text-sm text-slate-600">Ainda não há histórico registrado para este município.</p>
      ) : mostrarTabela ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <caption className="sr-only">Série histórica anual de repasses federais para a saúde</caption>
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                <th scope="col" className="py-2.5 pr-4">Ano</th>
                <th scope="col" className="py-2.5 px-4 text-right">Total anual (R$)</th>
                <th scope="col" className="py-2.5 px-4 text-right">Por habitante</th>
                <th scope="col" className="py-2.5 pl-4 text-right">Origem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {anos.map((item) => (
                <tr key={item.ano} className="hover:bg-slate-50">
                  <th scope="row" className="py-2.5 pr-4 font-mono-num font-semibold text-slate-900">
                    {item.ano}
                  </th>
                  <td className="py-2.5 px-4 text-right font-mono-num text-slate-900 whitespace-nowrap">
                    {formatarBRL(item.totalCentavos)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-num text-slate-700 whitespace-nowrap">
                    {item.perCapitaCentavos !== null ? `${formatarBRL(item.perCapitaCentavos)}/hab.` : '—'}
                  </td>
                  <td className="py-2.5 pl-4 text-right text-xs text-slate-600 whitespace-nowrap">
                    {item.origem === 'api' ? 'API oficial' : 'Amostra offline'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-4" role="list" aria-label={`Tendência anual para ${municipioNome}`}>
          {anos.map((item) => {
            const pct = Math.max(6, Math.round((item.totalCentavos / maxValor) * 100));
            return (
              <div key={item.ano} role="listitem" className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-mono-num text-sm font-semibold text-slate-900">
                    {item.ano}
                    <span className="ml-2 font-sans text-xs font-normal text-slate-500">
                      {item.origem === 'api' ? 'API oficial' : 'Modo offline'}
                    </span>
                  </span>
                  <span className="font-mono-num text-sm font-semibold text-slate-900 whitespace-nowrap">
                    {formatarBRL(item.totalCentavos)}
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-md h-3.5 overflow-hidden">
                  <div
                    className="h-full bg-teal-700 rounded-md transition-all duration-200"
                    style={{ width: `${pct}%` }}
                    aria-hidden="true"
                  />
                </div>
              </div>
            );
          })}
          {anos.length === 1 && (
            <p className="text-xs text-slate-600 pt-1">
              Dica: selecione outro ano no filtro superior (ex.: 2022 ou 2025) para adicionar novos pontos à série histórica.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
