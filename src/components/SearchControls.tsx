import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import type { MunicipioResumo } from '../types/finance';

interface SearchControlsProps {
  municipioSelecionado: MunicipioResumo;
  anoSelecionado: number;
  carregando: boolean;
  onConsultar: (municipio: MunicipioResumo, ano: number, forceRefresh?: boolean) => void;
}

const ANOS_DISPONIVEIS = [2025, 2024, 2023, 2022, 2021, 2020, 2019];

export function SearchControls({
  municipioSelecionado,
  anoSelecionado,
  carregando,
  onConsultar,
}: SearchControlsProps) {
  const inputId = useId();
  const selectAnoId = useId();
  const listboxId = useId();

  const [termo, setTermo] = useState(`${municipioSelecionado.nome} (${municipioSelecionado.uf})`);
  const [ano, setAno] = useState<number>(anoSelecionado);
  const [sugestoes, setSugestoes] = useState<MunicipioResumo[]>([]);
  const [aberto, setAberto] = useState(false);
  const [indiceAtivo, setIndiceAtivo] = useState(-1);
  const [buscandoMunicipios, setBuscandoMunicipios] = useState(false);
  const [erroBuscaMunicipios, setErroBuscaMunicipios] = useState<string | null>(null);
  const [municipioPendente, setMunicipioPendente] = useState<MunicipioResumo>(municipioSelecionado);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMunicipioPendente(municipioSelecionado);
    setTermo(`${municipioSelecionado.nome} (${municipioSelecionado.uf})`);
  }, [municipioSelecionado]);

  useEffect(() => {
    setAno(anoSelecionado);
  }, [anoSelecionado]);

  useEffect(() => {
    const aoClicarFora = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setAberto(false);
      }
    };
    document.addEventListener('mousedown', aoClicarFora);
    return () => document.removeEventListener('mousedown', aoClicarFora);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const qLimpo = termo.replace(/\s*\([A-Z]{2}\)\s*$/, '').trim();
    const timer = setTimeout(async () => {
      setBuscandoMunicipios(true);
      setErroBuscaMunicipios(null);
      try {
        const res = await fetch(`/api/municipios?q=${encodeURIComponent(qLimpo)}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error('Não foi possível buscar municípios.');
        }
        const data = (await res.json()) as { municipios: MunicipioResumo[] };
        setSugestoes(data.municipios || []);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setErroBuscaMunicipios('Não foi possível consultar a lista de municípios.');
        }
      } finally {
        setBuscandoMunicipios(false);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [termo]);

  const selecionarSugestao = (mun: MunicipioResumo) => {
    setMunicipioPendente(mun);
    setTermo(`${mun.nome} (${mun.uf})`);
    setAberto(false);
    setIndiceAtivo(-1);
    onConsultar(mun, ano, false);
  };

  const lidarTecladoInput = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!aberto && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setAberto(true);
      setIndiceAtivo(0);
      return;
    }
    if (!aberto) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIndiceAtivo((prev) => (prev + 1) % Math.max(1, sugestoes.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIndiceAtivo((prev) => (prev <= 0 ? Math.max(0, sugestoes.length - 1) : prev - 1));
    } else if (e.key === 'Enter' && indiceAtivo >= 0 && sugestoes[indiceAtivo]) {
      e.preventDefault();
      selecionarSugestao(sugestoes[indiceAtivo]);
    } else if (e.key === 'Escape') {
      setAberto(false);
      setIndiceAtivo(-1);
    }
  };

  const aoSubmeter = (e: React.FormEvent) => {
    e.preventDefault();
    setAberto(false);
    const exato = sugestoes.find(
      (m) => `${m.nome} (${m.uf})`.toLowerCase() === termo.trim().toLowerCase() || m.codigoIbge === termo.trim(),
    );
    const alvo = exato || municipioPendente;
    onConsultar(alvo, ano, false);
  };

  return (
    <section
      aria-labelledby="titulo-busca"
      className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6"
    >
      <div className="mb-4">
        <h2 id="titulo-busca" className="text-lg font-semibold text-slate-900">
          Consultar transferências por município e ano
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Pesquise qualquer um dos 5.571 municípios brasileiros pelo nome, sigla da UF ou código IBGE de 7 dígitos.
        </p>
      </div>

      <form onSubmit={aoSubmeter} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <div ref={containerRef} className="md:col-span-6 relative">
          <label htmlFor={inputId} className="block text-sm font-medium text-slate-800 mb-1.5">
            Município (nome ou código IBGE)
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              id={inputId}
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={aberto && sugestoes.length > 0}
              aria-controls={listboxId}
              aria-activedescendant={indiceAtivo >= 0 ? `${listboxId}-opt-${indiceAtivo}` : undefined}
              value={termo}
              onFocus={() => setAberto(true)}
              onChange={(e) => {
                setTermo(e.target.value);
                setAberto(true);
                setIndiceAtivo(-1);
              }}
              onKeyDown={lidarTecladoInput}
              placeholder="Ex.: Campinas, Sobral, 3550308..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-500 focus:border-teal-700"
            />
          </div>

          {aberto && (
            <ul
              id={listboxId}
              role="listbox"
              aria-label="Sugestões de municípios"
              className="absolute z-30 mt-1.5 w-full max-h-64 overflow-y-auto bg-white border border-slate-300 rounded-lg shadow-lg divide-y divide-slate-100"
            >
              {buscandoMunicipios && sugestoes.length === 0 ? (
                <li className="px-4 py-3 text-sm text-slate-600" role="status">
                  Buscando municípios...
                </li>
              ) : erroBuscaMunicipios ? (
                <li className="px-4 py-3 text-sm text-red-800" role="alert">
                  {erroBuscaMunicipios}
                </li>
              ) : sugestoes.length === 0 ? (
                <li className="px-4 py-3 text-sm text-slate-600" role="status">
                  Nenhum município encontrado para &ldquo;{termo}&rdquo;.
                </li>
              ) : (
                sugestoes.map((mun, idx) => {
                  const ativo = idx === indiceAtivo;
                  return (
                    <li
                      key={mun.codigoIbge}
                      id={`${listboxId}-opt-${idx}`}
                      role="option"
                      aria-selected={ativo || mun.codigoIbge === municipioPendente.codigoIbge}
                    >
                      <button
                        type="button"
                        onClick={() => selecionarSugestao(mun)}
                        className={`w-full text-left px-4 py-2.5 text-sm flex items-center justify-between gap-3 transition-colors ${
                          ativo ? 'bg-teal-50 text-teal-900 font-medium' : 'text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <span>
                          {mun.nome} <span className="text-slate-500">({mun.uf})</span>
                        </span>
                        <span className="font-mono-num text-xs text-slate-500">IBGE {mun.codigoIbge}</span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          )}
        </div>

        <div className="md:col-span-3">
          <label htmlFor={selectAnoId} className="block text-sm font-medium text-slate-800 mb-1.5">
            Ano de referência
          </label>
          <select
            id={selectAnoId}
            value={ano}
            onChange={(e) => {
              const novoAno = Number(e.target.value);
              setAno(novoAno);
              onConsultar(municipioPendente, novoAno, false);
            }}
            className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:border-teal-700"
          >
            {ANOS_DISPONIVEIS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-2">
          <button
            type="submit"
            disabled={carregando}
            className="flex-1 min-h-[44px] px-4 py-2 bg-teal-800 hover:bg-teal-900 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            {carregando ? 'Consultando...' : 'Consultar'}
          </button>
          <button
            type="button"
            disabled={carregando}
            onClick={() => onConsultar(municipioPendente, ano, true)}
            title="Forçar atualização da fonte oficial (ignora cache de 24h)"
            aria-label="Atualizar dados diretamente da API"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 rounded-lg transition-colors"
          >
            <RefreshCw aria-hidden="true" className={`w-4 h-4 ${carregando ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </form>
    </section>
  );
}
