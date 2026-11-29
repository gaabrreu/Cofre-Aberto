import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { AboutDataView } from './components/AboutDataView';
import { GlossaryView } from './components/GlossaryView';
import { MonthlyChart } from './components/MonthlyChart';
import { ProgramsTable } from './components/ProgramsTable';
import { SearchControls } from './components/SearchControls';
import { SummarySection } from './components/SummarySection';
import { TrendChart } from './components/TrendChart';
import type { MunicipioResumo, PainelMunicipioResposta } from './types/finance';
import { formatarDataPtBr } from './utils/healthFinance';

type AbaAtiva = 'painel' | 'glossario' | 'sobre';

const MUNICIPIO_INICIAL: MunicipioResumo = {
  codigoIbge: '3509502',
  nome: 'Campinas',
  uf: 'SP',
  regiao: 'Sudeste',
};

const ANO_INICIAL = 2024;

export default function App() {
  const [aba, setAba] = useState<AbaAtiva>('painel');
  const [municipioAtual, setMunicipioAtual] = useState<MunicipioResumo>(MUNICIPIO_INICIAL);
  const [anoAtual, setAnoAtual] = useState<number>(ANO_INICIAL);
  const [agrupamento, setAgrupamento] = useState<'programa' | 'acao'>('programa');
  const [dados, setDados] = useState<PainelMunicipioResposta | null>(null);
  const [carregando, setCarregando] = useState<boolean>(true);
  const [erro, setErro] = useState<string | null>(null);

  const consultarPainel = useCallback(
    async (municipio: MunicipioResumo, ano: number, forceRefresh = false) => {
      setMunicipioAtual(municipio);
      setAnoAtual(ano);
      setCarregando(true);
      setErro(null);

      try {
        const params = new URLSearchParams({
          codigoIbge: municipio.codigoIbge,
          ano: String(ano),
          forceRefresh: forceRefresh ? '1' : '0',
        });
        const res = await fetch(`/api/painel?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.erro || `Erro HTTP ${res.status} ao consultar dados.`);
        }
        setDados(json as PainelMunicipioResposta);
      } catch (err) {
        setErro(err instanceof Error ? err.message : 'Erro inesperado ao carregar dados.');
      } finally {
        setCarregando(false);
      }
    },
    [],
  );

  useEffect(() => {
    consultarPainel(MUNICIPIO_INICIAL, ANO_INICIAL, false);
  }, [consultarPainel]);

  const textoFonte = dados
    ? `Fonte: ${dados.fonteDados}, atualizado em ${formatarDataPtBr(dados.atualizadoEm)}`
    : 'Fonte: Portal da Transparência (CGU) e IBGE, atualizado em 29/11/2026';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <a href="#conteudo-principal" className="skip-link">
        Pular para o conteúdo principal
      </a>

      {/* Barra superior em 3 zonas (contrato Top Bar) */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-8">
          <a
            href="#conteudo-principal"
            onClick={(e) => {
              e.preventDefault();
              setAba('painel');
            }}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Cofre Aberto
          </a>

          <nav aria-label="Navegação principal" className="flex items-center gap-3 sm:gap-6">
            <button
              type="button"
              aria-current={aba === 'painel' ? 'page' : undefined}
              onClick={() => setAba('painel')}
              className={`min-h-[40px] px-0.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                aba === 'painel'
                  ? 'border-teal-800 text-teal-900 font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Painel
            </button>
            <button
              type="button"
              aria-current={aba === 'glossario' ? 'page' : undefined}
              onClick={() => setAba('glossario')}
              className={`min-h-[40px] px-0.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                aba === 'glossario'
                  ? 'border-teal-800 text-teal-900 font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Glossário
            </button>
            <button
              type="button"
              aria-current={aba === 'sobre' ? 'page' : undefined}
              onClick={() => setAba('sobre')}
              className={`min-h-[40px] px-0.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                aba === 'sobre'
                  ? 'border-teal-800 text-teal-900 font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Sobre os dados
            </button>
          </nav>

          <div className="hidden sm:flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                setAba('painel');
                consultarPainel(municipioAtual, anoAtual, false);
              }}
              className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-teal-800 hover:bg-teal-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Consultar município
            </button>
          </div>
        </div>
      </header>

      <main id="conteudo-principal" className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
              Transferências Federais para a Saúde Municipal
            </h1>
            <p className="text-sm sm:text-base text-slate-600 mt-1.5 max-w-2xl">
              Consulte quanto cada município brasileiro recebeu da União na área de Saúde, compare pela mediana do mesmo porte e exporte os dados abertos.
            </p>
          </div>
          <p className="text-xs text-slate-600 md:text-right shrink-0" data-testid="fonte-cabecalho">
            {textoFonte}
          </p>
        </div>

        {dados?.modoOffline && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-950"
          >
            <AlertTriangle aria-hidden="true" className="w-5 h-5 text-amber-800 shrink-0" />
            <div className="text-sm leading-relaxed">
              <strong className="font-semibold">
                Dados de {dados.atualizadoEm.slice(0, 10)} (modo offline)
              </strong>
              {dados.avisoCache ? ` — ${dados.avisoCache}` : ''}
            </div>
          </div>
        )}

        {aba === 'painel' && (
          <div className="space-y-6">
            <SearchControls
              municipioSelecionado={municipioAtual}
              anoSelecionado={anoAtual}
              carregando={carregando}
              onConsultar={consultarPainel}
            />

            {erro && (
              <div
                role="alert"
                className="bg-red-50 border border-red-300 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-red-950"
              >
                <div>
                  <h2 className="text-sm font-bold">Não foi possível concluir a consulta</h2>
                  <p className="text-sm mt-1">{erro}</p>
                </div>
                <button
                  type="button"
                  onClick={() => consultarPainel(municipioAtual, anoAtual, false)}
                  className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-red-900 hover:bg-red-950 text-white rounded-lg whitespace-nowrap shrink-0"
                >
                  <RefreshCw aria-hidden="true" className="w-4 h-4" />
                  <span>Tentar novamente</span>
                </button>
              </div>
            )}

            {carregando && (
              <div aria-busy="true" aria-label="Carregando dados do município" className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y md:divide-y-0 md:divide-x divide-slate-200">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="p-6 space-y-3 animate-pulse">
                      <div className="h-4 w-40 bg-slate-200 rounded" />
                      <div className="h-8 w-48 bg-slate-200 rounded" />
                      <div className="h-3 w-full bg-slate-100 rounded" />
                    </div>
                  ))}
                </div>
                <div className="h-72 bg-white border border-slate-200 rounded-xl p-6 animate-pulse">
                  <div className="h-5 w-52 bg-slate-200 rounded mb-6" />
                  <div className="h-44 w-full bg-slate-100 rounded" />
                </div>
              </div>
            )}

            {!carregando && !erro && dados && (
              <div className="space-y-6">
                <SummarySection dados={dados} />

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                  <div className="xl:col-span-7">
                    <MonthlyChart
                      serieMensal={dados.serieMensal}
                      ano={dados.ano}
                      municipioNome={dados.municipio.nome}
                    />
                  </div>
                  <div className="xl:col-span-5">
                    <TrendChart
                      tendencia={dados.tendenciaAnual}
                      municipioNome={dados.municipio.nome}
                    />
                  </div>
                </div>

                <ProgramsTable
                  dados={dados}
                  agrupamento={agrupamento}
                  onMudarAgrupamento={setAgrupamento}
                />
              </div>
            )}
          </div>
        )}

        {aba === 'glossario' && <GlossaryView />}

        {aba === 'sobre' && <AboutDataView />}
      </main>

      <footer className="bg-white border-t border-slate-200 mt-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-700">
          <p className="font-semibold text-slate-900">
            Informativo. Não substitui atendimento de saúde. Emergência: SAMU 192.
          </p>
          <p className="text-slate-600">{textoFonte}</p>
        </div>
      </footer>
    </div>
  );
}
