import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { PainelMunicipioResposta } from './src/types/finance.ts';
import {
  calcularPerCapitaCentavos,
  classificarFaixaPorte,
  compararComMediana,
  FAIXAS_PORTE,
} from './src/utils/healthFinance.ts';
import {
  buscarMunicipios as sqliteBuscarMunicipios,
  obterAgrupamento as sqliteObterAgrupamento,
  obterColetaCache as sqliteObterColetaCache,
  obterMunicipioPorCodigo as sqliteObterMunicipioPorCodigo,
  obterPerCapitasDaFaixa as sqliteObterPerCapitasDaFaixa,
  obterPopulacaoMunicipio as sqliteObterPopulacaoMunicipio,
  obterResumoFaixasNoBanco as sqliteObterResumoFaixasNoBanco,
  obterSerieMensal as sqliteObterSerieMensal,
  obterTendenciaHistorica as sqliteObterTendenciaHistorica,
  salvarColetaETransferencias as sqliteSalvarColetaETransferencias,
  upsertPopulacoes as sqliteUpsertPopulacoes,
} from './server/db.ts';
import {
  ApiTransparenciaErro,
  buscarPopulacaoIbgeAoVivo,
  buscarTransferenciasSaudePortal,
} from './server/externalClients.ts';
import {
  construirRegistrosOfflineParaMunicipio,
  executarSeedInicial,
} from './server/seed.ts';
import { isPostgresConfigured } from './src/db/index.ts';
import {
  pgBuscarMunicipios,
  pgObterAgrupamento,
  pgObterColetaCache,
  pgObterMunicipioPorCodigo,
  pgObterPerCapitasDaFaixa,
  pgObterPopulacaoMunicipio,
  pgObterResumoFaixasNoBanco,
  pgObterSerieMensal,
  pgObterTendenciaHistorica,
  pgSalvarColetaETransferencias,
  pgUpsertPopulacoes,
} from './src/db/repository.ts';

const PORT = Number(process.env.PORT) || 3000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

async function iniciarServidor() {
  const usarPostgres = isPostgresConfigured();

  // Em ambiente local sem Cloud SQL, inicializa o SQLite imediatamente;
  // com Cloud SQL (PostgreSQL), conexões e seed ocorrem sob demanda nas rotas (sem probe no boot).
  if (!usarPostgres) {
    executarSeedInicial(false);
  }

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.PORTAL_TRANSPARENCIA_KEY?.trim()),
    });
  });

  app.get('/api/municipios', async (req, res) => {
    try {
      const qRaw = typeof req.query.q === 'string' ? req.query.q.slice(0, 80) : '';
      const municipios = usarPostgres
        ? await pgBuscarMunicipios(qRaw, 25)
        : sqliteBuscarMunicipios(qRaw, 25);
      res.json({ municipios });
    } catch (err) {
      console.error('Erro em /api/municipios:', err);
      res.status(500).json({ erro: 'Não foi possível consultar a lista de municípios.' });
    }
  });

  app.get('/api/faixas', async (req, res) => {
    try {
      const anoParam = Number(req.query.ano) || 2024;
      const ano = Math.min(2026, Math.max(2019, Math.round(anoParam)));
      const contagem = usarPostgres
        ? await pgObterResumoFaixasNoBanco(ano)
        : sqliteObterResumoFaixasNoBanco(ano);
      const mapa = new Map(contagem.map((c) => [c.faixaId, Number(c.municipiosEmCache)]));

      res.json({
        ano,
        faixas: FAIXAS_PORTE.map((f) => ({
          ...f,
          municipiosEmCache: mapa.get(f.id) ?? 0,
        })),
      });
    } catch (err) {
      console.error('Erro em /api/faixas:', err);
      res.status(500).json({ erro: 'Não foi possível consultar o resumo por faixa.' });
    }
  });

  app.get('/api/painel', async (req, res) => {
    try {
      const codigoIbge = typeof req.query.codigoIbge === 'string' ? req.query.codigoIbge.trim() : '';
      const ano = Number(req.query.ano);
      const forceRefresh = req.query.forceRefresh === '1';

      if (!/^\d{7}$/.test(codigoIbge)) {
        res.status(400).json({
          erro: 'Código IBGE inválido. Informe os 7 dígitos numéricos do município.',
        });
        return;
      }

      if (!Number.isInteger(ano) || ano < 2019 || ano > 2026) {
        res.status(400).json({
          erro: 'Ano inválido. Selecione um ano entre 2019 e 2026.',
        });
        return;
      }

      const municipio = usarPostgres
        ? await pgObterMunicipioPorCodigo(codigoIbge)
        : sqliteObterMunicipioPorCodigo(codigoIbge);

      if (!municipio) {
        res.status(404).json({
          erro: 'Município não encontrado no cadastro oficial do IBGE.',
        });
        return;
      }

      let popInfo = usarPostgres
        ? await pgObterPopulacaoMunicipio(codigoIbge, ano)
        : sqliteObterPopulacaoMunicipio(codigoIbge, ano);

      if (!popInfo || (popInfo.anoPopulacao !== ano && ano !== 2023)) {
        try {
          const livePop = await buscarPopulacaoIbgeAoVivo(ano);
          const registros = Array.from(livePop.mapa.entries()).map(([ibge, populacao]) => ({
            codigoIbge: ibge,
            ano: livePop.anoEfetivo,
            populacao,
            fonte: livePop.fonte,
          }));
          if (registros.length > 0) {
            const hoje = new Date().toISOString().slice(0, 10);
            if (usarPostgres) {
              await pgUpsertPopulacoes(registros, hoje);
              popInfo = await pgObterPopulacaoMunicipio(codigoIbge, ano);
            } else {
              sqliteUpsertPopulacoes(registros, hoje);
              popInfo = sqliteObterPopulacaoMunicipio(codigoIbge, ano);
            }
          }
        } catch {
          // Mantém população já armazenada caso o IBGE esteja indisponível
        }
      }

      const cacheAtual = usarPostgres
        ? await pgObterColetaCache(codigoIbge, ano)
        : sqliteObterColetaCache(codigoIbge, ano);

      const agoraMs = Date.now();
      const cacheApiValido =
        cacheAtual &&
        cacheAtual.origem === 'api' &&
        !forceRefresh &&
        new Date(cacheAtual.expira_em).getTime() > agoraMs;

      let modoOffline = false;
      let fonteDados = 'Portal da Transparência (CGU) e IBGE';
      let atualizadoEm = cacheAtual?.coletado_em || new Date().toISOString();
      let avisoCache: string | undefined;

      if (cacheApiValido && cacheAtual) {
        modoOffline = false;
        atualizadoEm = cacheAtual.coletado_em;
        fonteDados = 'Portal da Transparência (CGU) · Cache (24h)';
      } else {
        try {
          const registrosApi = await buscarTransferenciasSaudePortal(codigoIbge, ano);
          const agoraIso = new Date().toISOString();
          const expiraIso = new Date(agoraMs + CACHE_TTL_MS).toISOString();

          if (usarPostgres) {
            await pgSalvarColetaETransferencias({
              codigoIbge,
              ano,
              status: 'ok',
              origem: 'api',
              mensagem: null,
              coletadoEm: agoraIso,
              expiraEm: expiraIso,
              registros: registrosApi,
            });
          } else {
            sqliteSalvarColetaETransferencias({
              codigoIbge,
              ano,
              status: 'ok',
              origem: 'api',
              mensagem: null,
              coletadoEm: agoraIso,
              expiraEm: expiraIso,
              registros: registrosApi,
            });
          }

          modoOffline = false;
          atualizadoEm = agoraIso;
          fonteDados = 'Portal da Transparência (CGU) e IBGE';
        } catch (err) {
          const ehErroApi = err instanceof ApiTransparenciaErro;
          const msgErro = err instanceof Error ? err.message : 'Falha na consulta à API externa.';

          if (cacheAtual && cacheAtual.origem === 'api') {
            modoOffline = true;
            atualizadoEm = cacheAtual.coletado_em;
            const dataCurta = cacheAtual.coletado_em.slice(0, 10);
            fonteDados = `Portal da Transparência (cache em ${dataCurta})`;
            avisoCache =
              ehErroApi && err.codigo === 'RATE_LIMIT'
                ? `Limite de requisições da API atingido. Dados de ${dataCurta} (modo offline).`
                : `Fonte externa indisponível (${msgErro}). Dados de ${dataCurta} (modo offline).`;
          } else {
            const offline = construirRegistrosOfflineParaMunicipio(
              codigoIbge,
              municipio.nome,
              ano,
              popInfo?.populacao ?? null,
            );
            const dataRefIso = `${offline.dataReferencia}T12:00:00.000Z`;
            const expiraIso = new Date(agoraMs - 1000).toISOString();

            if (usarPostgres) {
              await pgSalvarColetaETransferencias({
                codigoIbge,
                ano,
                status: 'offline_sample',
                origem: 'offline_sample',
                mensagem: `Dados de ${offline.dataReferencia} (modo offline)`,
                coletadoEm: dataRefIso,
                expiraEm: expiraIso,
                registros: offline.registros,
              });
            } else {
              sqliteSalvarColetaETransferencias({
                codigoIbge,
                ano,
                status: 'offline_sample',
                origem: 'offline_sample',
                mensagem: `Dados de ${offline.dataReferencia} (modo offline)`,
                coletadoEm: dataRefIso,
                expiraEm: expiraIso,
                registros: offline.registros,
              });
            }

            modoOffline = true;
            atualizadoEm = dataRefIso;
            fonteDados = offline.ehMunicipioAmostra
              ? 'Amostra de contingência (data/transferencias-sample.json)'
              : 'Estimativa estrutural de contingência (modo offline)';

            if (ehErroApi && err.codigo === 'RATE_LIMIT') {
              avisoCache = `Limite de requisições da API atingido no momento. Exibindo dados de ${offline.dataReferencia} (modo offline).`;
            } else if (ehErroApi && err.codigo === 'MISSING_KEY') {
              avisoCache = `Chave PORTAL_TRANSPARENCIA_KEY ausente no servidor. Exibindo dados de ${offline.dataReferencia} (modo offline).`;
            } else {
              avisoCache = `Não foi possível atualizar pela API (${msgErro}). Exibindo dados de ${offline.dataReferencia} (modo offline).`;
            }
          }
        }
      }

      const serieMensal = usarPostgres
        ? await pgObterSerieMensal(codigoIbge, ano)
        : sqliteObterSerieMensal(codigoIbge, ano);
      const totalCentavos = serieMensal.reduce((acc, m) => acc + m.valorCentavos, 0);
      const populacao = popInfo?.populacao ?? null;
      const perCapitaCentavos = calcularPerCapitaCentavos(totalCentavos, populacao);

      let comparacao = null;
      if (populacao && populacao > 0) {
        const faixa = classificarFaixaPorte(populacao);
        const perCapitasFaixa = usarPostgres
          ? await pgObterPerCapitasDaFaixa(faixa.id, ano)
          : sqliteObterPerCapitasDaFaixa(faixa.id, ano);
        comparacao = compararComMediana(perCapitaCentavos, faixa, perCapitasFaixa);
      }

      const porPrograma = usarPostgres
        ? await pgObterAgrupamento(codigoIbge, ano, 'programa', totalCentavos)
        : sqliteObterAgrupamento(codigoIbge, ano, 'programa', totalCentavos);
      const porAcao = usarPostgres
        ? await pgObterAgrupamento(codigoIbge, ano, 'acao', totalCentavos)
        : sqliteObterAgrupamento(codigoIbge, ano, 'acao', totalCentavos);
      const tendenciaAnual = usarPostgres
        ? await pgObterTendenciaHistorica(codigoIbge)
        : sqliteObterTendenciaHistorica(codigoIbge);

      const resposta: PainelMunicipioResposta = {
        municipio,
        ano,
        populacao,
        anoPopulacao: popInfo?.anoPopulacao ?? null,
        fontePopulacao: popInfo?.fonte ?? 'IBGE',
        totalCentavos,
        perCapitaCentavos,
        comparacao,
        serieMensal,
        porPrograma,
        porAcao,
        tendenciaAnual,
        fonteDados,
        atualizadoEm,
        modoOffline,
        avisoCache,
      };

      res.json(resposta);
    } catch (err) {
      console.error('Erro em /api/painel:', err);
      res.status(500).json({ erro: 'Não foi possível carregar os dados deste município no momento.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build de produção não encontrado. Execute npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cofre Aberto servidor ativo em http://localhost:${PORT}`);
  });
}

iniciarServidor().catch((err) => {
  console.error('Erro fatal ao iniciar servidor Cofre Aberto:', err);
  process.exit(1);
});
