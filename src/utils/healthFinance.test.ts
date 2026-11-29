import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcularMediana,
  calcularPerCapitaCentavos,
  classificarFaixaPorte,
  compararComMediana,
  formatarBRL,
  gerarCsvTransferencias,
  parseValorBRLToCentavos,
} from './healthFinance';

test('parseValorBRLToCentavos converte formatos brasileiros e decimais com exatidão', () => {
  assert.equal(parseValorBRLToCentavos('1.234.567,89'), 123456789);
  assert.equal(parseValorBRLToCentavos('R$ 500,00'), 50000);
  assert.equal(parseValorBRLToCentavos('42000.50'), 4200050);
  assert.equal(parseValorBRLToCentavos(123.45), 12345);
  assert.equal(parseValorBRLToCentavos(''), 0);
  assert.equal(parseValorBRLToCentavos(null), 0);
});

test('classificarFaixaPorte classifica municípios nas 5 faixas corretamente', () => {
  assert.equal(classificarFaixaPorte(15000).id, 'ate_20k');
  assert.equal(classificarFaixaPorte(20000).id, 'ate_20k');
  assert.equal(classificarFaixaPorte(35000).id, '20k_50k');
  assert.equal(classificarFaixaPorte(85000).id, '50k_100k');
  assert.equal(classificarFaixaPorte(250000).id, '100k_500k');
  assert.equal(classificarFaixaPorte(11895578).id, 'acima_500k');
});

test('calcularMediana lida com listas ímpares, pares e vazias', () => {
  assert.equal(calcularMediana([300, 100, 200]), 200);
  assert.equal(calcularMediana([100, 200, 300, 400]), 250);
  assert.equal(calcularMediana([]), null);
});

test('calcularPerCapitaCentavos e compararComMediana calculam diferença neutra', () => {
  const perCapita = calcularPerCapitaCentavos(10000000, 1000); // R$ 100.000,00 / 1.000 hab = R$ 100,00/hab = 10000 centavos
  assert.equal(perCapita, 10000);

  const faixa = classificarFaixaPorte(1000);
  const comp = compararComMediana(perCapita, faixa, [8000, 8000, 12000]); // mediana = 8000 (R$ 80,00/hab)
  assert.equal(comp.medianaPerCapitaCentavos, 8000);
  assert.equal(comp.posicaoTexto, 'acima');
  assert.equal(comp.diferencaPercentual, 25);
  assert.match(comp.descricaoAcessivel, /25,0% acima da mediana/);
});

test('formatarBRL formata valores em reais corretamente', () => {
  assert.equal(formatarBRL(123456).replace(/\u00a0/g, ' '), 'R$ 1.234,56');
});

test('gerarCsvTransferencias gera CSV UTF-8 com BOM, total exato e proteção contra fórmula', () => {
  const csv = gerarCsvTransferencias({
    municipioNome: 'Campinas',
    uf: 'SP',
    codigoIbge: '3509502',
    ano: 2024,
    agrupamento: 'programa',
    itens: [
      {
        codigo: '5118',
        nome: '=Atenção Primária à Saúde',
        tipo: 'programa',
        quantidadeRegistros: 12,
        valorCentavos: 15000000,
        percentualTotal: 100,
      },
    ],
    totalCentavos: 15000000,
    fonteDados: 'Portal da Transparência',
  });

  assert.ok(csv.startsWith('\uFEFFMunicípio;UF;Código IBGE;Ano;Agrupamento;Código;Programa;'));
  assert.ok(csv.includes("'=Atenção Primária à Saúde"));
  assert.ok(csv.includes(';TOTAL;Total geral filtrado (Função 10 - Saúde);12;150000,00;100,00'));
});
