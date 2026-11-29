import { useId, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';

interface TermoGlossario {
  id: string;
  titulo: string;
  resumoSimples: string;
  explicacaoDetalhada: string;
  fonteOficial: string;
}

const TERMOS_GLOSSARIO: TermoGlossario[] = [
  {
    id: 'fundo-a-fundo',
    titulo: 'Fundo a fundo',
    resumoSimples:
      'É o repasse direto de dinheiro do Fundo Nacional de Saúde (União) para o Fundo Municipal de Saúde, sem precisar assinar convênio para cada pagamento.',
    explicacaoDetalhada:
      'Regulamentada pela Lei nº 8.142/1990 e pela Portaria de Consolidação GM/MS nº 6/2017, a transferência fundo a fundo garante regularidade e agilidade no financiamento do SUS. Para receber, o município precisa manter Conselho de Saúde ativo, Plano de Saúde aprovado, Fundo Municipal de Saúde constituído e enviar o Relatório Anual de Gestão.',
    fonteOficial: 'Fundo Nacional de Saúde (FNS / Ministério da Saúde) e Lei nº 8.142/1990',
  },
  {
    id: 'emenda-parlamentar',
    titulo: 'Emenda parlamentar',
    resumoSimples:
      'É o recurso incluído no orçamento federal por deputados federais, senadores ou bancadas estaduais para apoiar ações ou obras de saúde no município.',
    explicacaoDetalhada:
      'Na saúde, essas indicações costumam financiar o incremento temporário do custeio da atenção primária e especializada ou a compra de equipamentos e construção de unidades. A Constituição determina que ao menos metade das emendas individuais seja destinada a ações e serviços públicos de saúde.',
    fonteOficial: 'Portal da Transparência (CGU) e Constituição Federal, art. 166, § 9º',
  },
  {
    id: 'bloco-de-financiamento',
    titulo: 'Bloco de financiamento',
    resumoSimples:
      'São as grandes caixas organizadoras em que o Ministério da Saúde divide os repasses do SUS para os municípios aplicarem os recursos.',
    explicacaoDetalhada:
      'Desde a Portaria GM/MS nº 3.992/2017 (incorporada à Portaria de Consolidação nº 6/2017), os recursos federais transferidos fundo a fundo passaram a ser organizados em dois blocos principais: Bloco de Manutenção das Ações e Serviços Públicos de Saúde (custeio do dia a dia) e Bloco de Estruturação da Rede de Serviços Públicos de Saúde (investimentos, obras e equipamentos).',
    fonteOficial: 'Ministério da Saúde — Portaria GM/MS nº 3.992/2017 e FNS',
  },
  {
    id: 'funcao-saude',
    titulo: 'Função 10 — Saúde',
    resumoSimples:
      'Código oficial do orçamento público brasileiro que identifica despesas voltadas exclusivamente para ações e serviços de saúde.',
    explicacaoDetalhada:
      'Na Classificação Funcional da Despesa Pública (Portaria MOG nº 42/1999), toda despesa federal recebe um código de função. O código 10 identifica a área de Saúde, englobando subfunções como Atenção Básica (301), Assistência Hospitalar e Ambulatorial (302), Suporte Profilático e Terapêutico (303) e Vigilância Sanitária/Epidemiológica (304/305).',
    fonteOficial: 'Secretaria do Tesouro Nacional (STN) e Portal da Transparência (CGU)',
  },
  {
    id: 'valor-por-habitante',
    titulo: 'Valor por habitante (per capita)',
    resumoSimples:
      'É o total de recursos federais recebidos no ano dividido pelo número de moradores do município segundo o IBGE.',
    explicacaoDetalhada:
      'Ajuda conselheiros e cidadãos a comparar municípios de tamanhos parecidos em uma mesma base proporcional. Porém, um valor maior ou menor por habitante não significa irregularidade: cidades que atendem pacientes de municípios vizinhos em hospitais regionais ou que receberam obras pontuais tendem a registrar valores por habitante mais altos.',
    fonteOficial: 'Metodologia do painel Cofre Aberto com base populacional do IBGE',
  },
];

export function GlossaryView() {
  const buscaId = useId();
  const [termoBusca, setTermoBusca] = useState('');

  const termosFiltrados = TERMOS_GLOSSARIO.filter((t) => {
    const q = termoBusca.trim().toLowerCase();
    if (!q) return true;
    return (
      t.titulo.toLowerCase().includes(q) ||
      t.resumoSimples.toLowerCase().includes(q) ||
      t.explicacaoDetalhada.toLowerCase().includes(q)
    );
  });

  return (
    <section aria-labelledby="titulo-glossario" className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <BookOpen aria-hidden="true" className="w-6 h-6 text-teal-800 mt-1 shrink-0" />
          <div>
            <h2 id="titulo-glossario" className="text-2xl font-bold text-slate-900">
              Glossário Cidadão de Financiamento do SUS
            </h2>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Explicações em linguagem direta, baseadas nas normas do Ministério da Saúde, do Fundo Nacional de Saúde e do Portal da Transparência, para apoiar conselheiros, vereadores, imprensa e população.
            </p>
          </div>
        </div>

        <div className="mt-5 max-w-md">
          <label htmlFor={buscaId} className="block text-sm font-medium text-slate-800 mb-1.5">
            Filtrar termos do glossário
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              id={buscaId}
              type="search"
              value={termoBusca}
              onChange={(e) => setTermoBusca(e.target.value)}
              placeholder="Ex.: fundo a fundo, emenda, bloco..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-500"
            />
          </div>
        </div>
      </div>

      {termosFiltrados.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <p className="text-sm text-slate-700">Nenhum termo encontrado para "{termoBusca}".</p>
        </div>
      ) : (
        <div className="space-y-4">
          {termosFiltrados.map((item) => (
            <article
              key={item.id}
              className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6"
            >
              <h3 className="text-lg font-bold text-slate-900">{item.titulo}</h3>
              <p className="mt-2 text-base text-slate-800 font-medium leading-relaxed">
                {item.resumoSimples}
              </p>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-3xl">
                {item.explicacaoDetalhada}
              </p>
              <p className="mt-3 text-xs text-slate-500">
                Referência oficial: {item.fonteOficial}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
