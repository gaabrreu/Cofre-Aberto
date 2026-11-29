import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Script utilitário para os estudantes capturarem uma amostra real (HTTP 200)
 * da API do Portal da Transparência usando a chave PORTAL_TRANSPARENCIA_KEY do .env.
 * Uso: npx tsx scripts/capture-sample.ts 3550308 202401
 */
async function main() {
  const key = process.env.PORTAL_TRANSPARENCIA_KEY?.trim();
  if (!key) {
    console.error('Erro: defina PORTAL_TRANSPARENCIA_KEY no arquivo .env antes de executar este script.');
    process.exit(1);
  }

  const codigoIbge = process.argv[2] || '3550308';
  const mesAno = process.argv[3] || '202401';

  const url = `https://api.portaldatransparencia.gov.br/api-de-dados/despesas/transferencias?mesAno=${encodeURIComponent(mesAno)}&codigoIbge=${encodeURIComponent(codigoIbge)}&pagina=1`;
  const res = await fetch(url, {
    headers: {
      'chave-api-dados': key,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    const body = await res.text();
    console.error(`Falha na consulta: HTTP ${res.status} — ${body}`);
    process.exit(1);
  }

  const dados = await res.json();
  const outPath = path.resolve(process.cwd(), `data/captura-real-${codigoIbge}-${mesAno}.json`);
  fs.writeFileSync(outPath, JSON.stringify({ capturadoEm: new Date().toISOString(), codigoIbge, mesAno, dados }, null, 2));
  console.log(`Amostra real salva em ${outPath} (${Array.isArray(dados) ? dados.length : 0} registros).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
