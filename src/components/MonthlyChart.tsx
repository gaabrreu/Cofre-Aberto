import { useState } from 'react';
import { Table } from 'lucide-react';
import type { SerieMensalItem } from '../types/finance';
import { formatarBRL } from '../utils/healthFinance';

interface MonthlyChartProps {
  serieMensal: SerieMensalItem[];
  ano: number;
  municipioNome: string;
}

export function MonthlyChart({ serieMensal, ano, municipioNome }: MonthlyChartProps) {
  const [mostrarTabela, setMostrarTabela] = useState(false);
  const [mesFocado, setMesFocado] = useState<SerieMensalItem | null>(null);

  const maiorValor = Math.max(1, ...serieMensal.map((m) => m.valorCentavos));
  const totalAnual = serieMensal.reduce((acc, m) => acc + m.valorCentavos, 0);

  const larguraSvg = 720;
  const alturaSvg = 260;
  const margemEsq = 76;
  const margemDir = 16;
  const margemTopo = 20;
  const margemBase = 36;
  const areaLargura = larguraSvg - margemEsq - margemDir;
  const areaAltura = alturaSvg - margemTopo - margemBase;
  const larguraColuna = areaLargura / 12;

  const passosY = [0, 0.25, 0.5, 0.75, 1];

  const descricaoResumo = `Gráfico de barras com repasses mensais para a saúde de ${municipioNome} em ${ano}. Total anual de ${formatarBRL(totalAnual)}.`;

  return (
    <section
      aria-labelledby="titulo-grafico-mensal"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <div>
          <h3 id="titulo-grafico-mensal" className="text-lg font-semibold text-slate-900">
            Distribuição mensal em {ano}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Valores mensais transferidos na Função 10 (Saúde). Use o botão ao lado para alternar com a tabela acessível.
          </p>
        </div>

        <button
          type="button"
          aria-pressed={mostrarTabela}
          onClick={() => setMostrarTabela((v) => !v)}
          className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-800 whitespace-nowrap shrink-0"
        >
          <Table aria-hidden="true" className="w-4 h-4" />
          <span>{mostrarTabela ? 'Ver gráfico em barras' : 'Ver alternativa em tabela'}</span>
        </button>
      </div>

      {totalAnual === 0 ? (
        <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg bg-slate-50">
          <p className="text-sm font-medium text-slate-700">
            Nenhuma transferência federal registrada na Função Saúde para este município em {ano}.
          </p>
        </div>
      ) : mostrarTabela ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <caption className="sr-only">{descricaoResumo}</caption>
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                <th scope="col" className="py-2.5 pr-4">Mês</th>
                <th scope="col" className="py-2.5 px-4 text-right">Valor transferido (R$)</th>
                <th scope="col" className="py-2.5 pl-4 text-right">Participação no ano</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {serieMensal.map((item) => {
                const pct = totalAnual > 0 ? ((item.valorCentavos / totalAnual) * 100).toFixed(1) : '0.0';
                return (
                  <tr key={item.mes} className="hover:bg-slate-50">
                    <th scope="row" className="py-2.5 pr-4 font-medium text-slate-900">
                      {item.nomeMes}/{ano}
                    </th>
                    <td className="py-2.5 px-4 text-right font-mono-num text-slate-900">
                      {formatarBRL(item.valorCentavos)}
                    </td>
                    <td className="py-2.5 pl-4 text-right font-mono-num text-slate-600">
                      {pct.replace('.', ',')}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div>
          <div className="min-h-[24px] mb-2 text-xs text-slate-700 font-medium" aria-live="polite">
            {mesFocado ? (
              <span>
                {mesFocado.nomeMes}/{ano}:{' '}
                <strong className="font-mono-num text-teal-900">{formatarBRL(mesFocado.valorCentavos)}</strong>
              </span>
            ) : (
              <span className="text-slate-500">Passe o mouse ou navegue por teclado sobre uma barra para ver o valor exato.</span>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${larguraSvg} ${alturaSvg}`}
              role="img"
              aria-label={descricaoResumo}
              className="w-full min-w-[520px] h-auto select-none"
            >
              {passosY.map((fator) => {
                const y = margemTopo + areaAltura - areaAltura * fator;
                const valReais = (maiorValor * fator) / 100;
                const rotuloCurto =
                  valReais >= 1_000_000
                    ? `R$ ${(valReais / 1_000_000).toFixed(1).replace('.', ',')}M`
                    : valReais >= 1_000
                      ? `R$ ${(valReais / 1_000).toFixed(0)}k`
                      : `R$ ${valReais.toFixed(0)}`;
                return (
                  <g key={fator}>
                    <line
                      x1={margemEsq}
                      y1={y}
                      x2={larguraSvg - margemDir}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray={fator === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={margemEsq - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-500 text-[11px]"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {rotuloCurto}
                    </text>
                  </g>
                );
              })}

              {serieMensal.map((item, idx) => {
                const alturaBarra = Math.max(2, (item.valorCentavos / maiorValor) * areaAltura);
                const x = margemEsq + idx * larguraColuna + larguraColuna * 0.18;
                const w = larguraColuna * 0.64;
                const y = margemTopo + areaAltura - alturaBarra;
                const ativo = mesFocado?.mes === item.mes;

                return (
                  <g
                    key={item.mes}
                    tabIndex={0}
                    role="button"
                    aria-label={`${item.nomeMes} de ${ano}: ${formatarBRL(item.valorCentavos)}`}
                    onMouseEnter={() => setMesFocado(item)}
                    onMouseLeave={() => setMesFocado(null)}
                    onFocus={() => setMesFocado(item)}
                    onBlur={() => setMesFocado(null)}
                    className="cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-900"
                  >
                    <rect
                      x={x}
                      y={y}
                      width={w}
                      height={alturaBarra}
                      rx={4}
                      fill={ativo ? '#0f766e' : '#0d9488'}
                      stroke={ativo ? '#0f172a' : 'transparent'}
                      strokeWidth={ativo ? 2 : 0}
                      opacity={ativo ? 1 : 0.85}
                    />
                    <text
                      x={x + w / 2}
                      y={alturaSvg - 12}
                      textAnchor="middle"
                      className="fill-slate-700 text-[11px] font-medium"
                    >
                      {item.nomeMes}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}
    </section>
  );
}
