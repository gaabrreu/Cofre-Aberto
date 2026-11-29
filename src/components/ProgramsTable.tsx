import { useId, useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { PainelMunicipioResposta } from '../types/finance';
import { formatarBRL, gerarCsvTransferencias } from '../utils/healthFinance';

interface ProgramsTableProps {
  dados: PainelMunicipioResposta;
  agrupamento: 'programa' | 'acao';
  onMudarAgrupamento: (tipo: 'programa' | 'acao') => void;
}

export function ProgramsTable({ dados, agrupamento, onMudarAgrupamento }: ProgramsTableProps) {
  const filtroId = useId();
  const [filtro, setFiltro] = useState('');

  const itensBase = agrupamento === 'programa' ? dados.porPrograma : dados.porAcao;

  const itensFiltrados = useMemo(() => {
    const q = filtro.trim().toLowerCase();
    const lista = q
      ? itensBase.filter(
          (i) => i.nome.toLowerCase().includes(q) || i.codigo.toLowerCase().includes(q),
        )
      : itensBase;
    return [...lista].sort((a, b) => b.valorCentavos - a.valorCentavos);
  }, [itensBase, filtro]);

  const exportarCsv = () => {
    const conteudo = gerarCsvTransferencias({
      municipioNome: dados.municipio.nome,
      uf: dados.municipio.uf,
      codigoIbge: dados.municipio.codigoIbge,
      ano: dados.ano,
      agrupamento,
      itens: itensFiltrados,
      totalCentavos: itensFiltrados.reduce((acc, i) => acc + i.valorCentavos, 0),
      fonteDados: dados.fonteDados,
    });

    const blob = new Blob([conteudo], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const slugMun = dados.municipio.nome
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-');
    link.href = url;
    link.download = `cofre-aberto-${slugMun}-${dados.ano}-${agrupamento}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-labelledby="titulo-tabela-programas"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-5">
        <div>
          <h3 id="titulo-tabela-programas" className="text-lg font-semibold text-slate-900">
            Detalhamento por {agrupamento === 'programa' ? 'Programa Orçamentário' : 'Ação Orçamentária'}
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Ordenado do maior para o menor valor transferido no ano de {dados.ano}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200" role="group" aria-label="Agrupamento da tabela">
            <button
              type="button"
              aria-pressed={agrupamento === 'programa'}
              onClick={() => onMudarAgrupamento('programa')}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                agrupamento === 'programa'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Por Programa
            </button>
            <button
              type="button"
              aria-pressed={agrupamento === 'acao'}
              onClick={() => onMudarAgrupamento('acao')}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                agrupamento === 'acao'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Por Ação
            </button>
          </div>

          <button
            type="button"
            onClick={exportarCsv}
            disabled={itensFiltrados.length === 0}
            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-800 hover:bg-teal-900 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download aria-hidden="true" className="w-4 h-4" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      <div className="mb-4 max-w-md">
        <label htmlFor={filtroId} className="block text-xs font-medium text-slate-700 mb-1">
          Filtrar por código ou nome
        </label>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            id={filtroId}
            type="search"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder={`Buscar ${agrupamento === 'programa' ? 'programa' : 'ação'}...`}
            className="w-full min-h-[40px] pl-9 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-500"
          />
        </div>
      </div>

      {itensFiltrados.length === 0 ? (
        <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg bg-slate-50">
          <p className="text-sm font-medium text-slate-700">
            Nenhum registro encontrado para o filtro informado.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <caption className="sr-only">
              Tabela de transferências para saúde agrupadas por {agrupamento}, ordenadas por maior valor
            </caption>
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                <th scope="col" className="py-3 pr-3 w-24">Código</th>
                <th scope="col" className="py-3 px-3">{agrupamento === 'programa' ? 'Programa' : 'Ação orçamentária'}</th>
                <th scope="col" className="py-3 px-3 text-right">Lançamentos</th>
                <th scope="col" className="py-3 px-3 text-right">Participação</th>
                <th scope="col" className="py-3 pl-3 text-right">Total (R$)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {itensFiltrados.map((item) => (
                <tr key={`${item.codigo}-${item.nome}`} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 pr-3 font-mono-num text-xs text-slate-600 align-top">
                    {item.codigo}
                  </td>
                  <th scope="row" className="py-3 px-3 font-medium text-slate-900 text-left align-top">
                    {item.nome}
                  </th>
                  <td className="py-3 px-3 text-right font-mono-num text-slate-700 align-top">
                    {item.quantidadeRegistros}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num text-slate-700 align-top">
                    {item.percentualTotal.toFixed(1).replace('.', ',')}%
                  </td>
                  <td className="py-3 pl-3 text-right font-mono-num font-semibold text-slate-900 align-top whitespace-nowrap">
                    {formatarBRL(item.valorCentavos)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-300 bg-slate-50/70 font-semibold text-slate-900">
                <td colSpan={2} className="py-3 pr-3">
                  Total exibido ({itensFiltrados.length} {itensFiltrados.length === 1 ? 'item' : 'itens'})
                </td>
                <td className="py-3 px-3 text-right font-mono-num">
                  {itensFiltrados.reduce((acc, i) => acc + i.quantidadeRegistros, 0)}
                </td>
                <td className="py-3 px-3 text-right font-mono-num">
                  {itensFiltrados.reduce((acc, i) => acc + i.percentualTotal, 0).toFixed(1).replace('.', ',')}%
                </td>
                <td className="py-3 pl-3 text-right font-mono-num whitespace-nowrap">
                  {formatarBRL(itensFiltrados.reduce((acc, i) => acc + i.valorCentavos, 0))}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
