import { Lock, Scale } from 'lucide-react';

export function AboutDataView() {
  return (
    <section aria-labelledby="titulo-sobre-dados" className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <h2 id="titulo-sobre-dados" className="text-2xl font-bold text-slate-900">
          Sobre os dados, fontes e limitações
        </h2>
        <p className="text-sm text-slate-600 mt-1.5 max-w-3xl leading-relaxed">
          O Cofre Aberto reúne dados públicos e agregados sobre repasses federais para a função Saúde (código 10) nos municípios brasileiros, com foco em transparência cívica.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <article className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-3">
          <h3 className="text-lg font-semibold text-slate-900">1. Fontes oficiais utilizadas</h3>
          <ul className="space-y-3 text-sm text-slate-700 leading-relaxed">
            <li>
              <strong className="text-slate-900">Portal da Transparência (CGU):</strong>{' '}
              endpoint <span className="font-mono-num text-xs">GET /api-de-dados/despesas/transferencias</span>, consultado exclusivamente pelo servidor com chave privada em variável de ambiente.
            </li>
            <li>
              <strong className="text-slate-900">IBGE Localidades:</strong>{' '}
              <span className="font-mono-num text-xs">GET /api/v1/localidades/municipios</span> para os 5.571 municípios, UF e região.
            </li>
            <li>
              <strong className="text-slate-900">IBGE Agregados (População):</strong>{' '}
              Agregado <span className="font-mono-num text-xs">6579</span> (variável <span className="font-mono-num text-xs">9324</span> — População residente estimada) e Agregado{' '}
              <span className="font-mono-num text-xs">4714</span> (variável <span className="font-mono-num text-xs">93</span> — Censo Demográfico 2022).
            </li>
          </ul>
        </article>

        <article className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-3">
          <h3 className="text-lg font-semibold text-slate-900">2. Limitações conhecidas</h3>
          <ul className="space-y-3 text-sm text-slate-700 leading-relaxed">
            <li>
              <strong className="text-slate-900">Filtro de função no servidor:</strong>{' '}
              o endpoint <span className="font-mono-num text-xs">/despesas/transferencias</span> não aceita filtro <span className="font-mono-num text-xs">funcao</span> na query; por isso o servidor consulta os meses de janeiro a dezembro e filtra os registros com <span className="font-mono-num text-xs">funcao.codigo = "10"</span> (Saúde).
            </li>
            <li>
              <strong className="text-slate-900">Limites de requisição (CGU):</strong>{' '}
              a API federal impõe limite de 400 req/min (diurno) e 700 req/min (00h–06h). Para proteger a cota e acelerar consultas, resultados são mantidos em cache por <strong>24 horas</strong>.
            </li>
            <li>
              <strong className="text-slate-900">População de 2022 e 2023:</strong>{' '}
              no IBGE Agregados 6579 não há estimativas publicadas para 2022 e 2023 devido ao Censo 2022. Para 2022 e 2023 o sistema utiliza o Censo 2022 (Agregado 4714).
            </li>
            <li>
              <strong className="text-slate-900">Mediana por faixa de porte:</strong>{' '}
              calculada sobre os municípios da mesma faixa já coletados para o ano selecionado.
            </li>
          </ul>
        </article>

        <article className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Scale aria-hidden="true" className="w-5 h-5 text-teal-800" />
            <h3 className="text-lg font-semibold text-slate-900">3. Interpretação responsável</h3>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">
            Comparações por valor por habitante servem apenas para contextualizar o financiamento público. Valores acima ou abaixo da mediana <strong>não sugerem irregularidade</strong>: municípios polo recebem mais recursos por atenderem população de cidades vizinhas, enquanto municípios menores dependem de adesão a programas específicos e repasses estaduais/próprios não refletidos nos repasses diretos da União.
          </p>
        </article>

        <article className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Lock aria-hidden="true" className="w-5 h-5 text-teal-800" />
            <h3 className="text-lg font-semibold text-slate-900">4. Privacidade e dados agregados</h3>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">
            O Cofre Aberto <strong>não possui login, não utiliza cookies de rastreamento ou analytics</strong> e não coleta, armazena nem envia nenhum dado pessoal. Toda a plataforma opera exclusivamente com dados públicos e agregados por município.
          </p>
        </article>
      </div>
    </section>
  );
}
