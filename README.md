# Cofre Aberto — Transferências Federais para a Saúde Municipal

Painel público para conselheiros de saúde, vereadores, imprensa e cidadãos acompanharem quanto cada município brasileiro recebe da União na função **Saúde (código 10)**, com cálculo por habitante, comparação descritiva pela mediana de municípios do mesmo porte populacional, detalhamento mensal, séries históricas, tabela por programa/ação, exportação em CSV e glossário cidadão.

---

## 1. Problema

Os dados de repasses federais para a saúde são públicos, mas ficam dispersos entre consultas mensais do Portal da Transparência e tabelas demográficas do IBGE, dificultando a leitura rápida por quem fiscaliza políticas locais de saúde. O **Cofre Aberto** centraliza esses dados em uma interface acessível (WCAG AA, navegação por teclado, mobile-first), protegendo a chave da API exclusivamente no servidor Node e armazenando os resultados em banco relacional (Cloud SQL PostgreSQL ou SQLite local) com cache de 24 horas.

---

## 2. Fontes de Dados Oficiais

### A) Portal da Transparência (CGU)
- **URL base:** `https://api.portaldatransparencia.gov.br/api-de-dados`
- **Swagger / OpenAPI verificado:** `https://api.portaldatransparencia.gov.br/v3/api-docs`
- **Endpoint principal utilizado:** `GET /api-de-dados/despesas/transferencias`
  - **Parâmetros:** `mesAno` (`AAAAMM`, obrigatório), `pagina` (inteiro, obrigatório), `codigoIbge` (7 dígitos, opcional), `codigoOrgao` (SIAFI, opcional), `tipoTransferencia` (opcional), `uf` (opcional).
  - **Cabeçalho de autenticação:** `chave-api-dados: <PORTAL_TRANSPARENCIA_KEY>` (enviada exclusivamente pelo servidor).
  - **Nível de granularidade:** transferência mensal por município favorecido, programa, ação e classificação funcional (`funcao.codigo = "10"` para Saúde).
  - **Exemplo real do contrato `TransferenciaDTO` (Swagger `/v3/api-docs`):**
    ```json
    {
      "id": 123456,
      "mesAno": 202401,
      "tipoTransferencia": "Fundo a Fundo",
      "orgao": { "codigo": "36000", "descricao": "Ministério da Saúde" },
      "tipoFavorecido": "Município",
      "favorecido": { "codigo": "3509502", "descricao": "FUNDO MUNICIPAL DE SAUDE DE CAMPINAS" },
      "funcao": { "codigo": "10", "descricao": "Saúde" },
      "programa": { "codigo": "5118", "descricao": "Atenção Primária à Saúde" },
      "acao": { "codigo": "219A", "descricao": "Piso de Atenção Primária à Saúde" },
      "valor": "12500000,00"
    }
    ```

### B) IBGE — Localidades
- **URL:** `https://servicodados.ibge.gov.br/api/v1/localidades/municipios?orderBy=nome`
- **Nível:** municipal (5.571 municípios).
- **Exemplo real de resposta (`HTTP 200`):**
  ```json
  {
    "id": 5200050,
    "nome": "Abadia de Goiás",
    "microrregiao": {
      "mesorregiao": {
        "UF": { "id": 52, "sigla": "GO", "nome": "Goiás", "regiao": { "id": 5, "sigla": "CO", "nome": "Centro-Oeste" } }
      }
    }
  }
  ```

### C) IBGE — Agregados (População)
- **URL (Estimativas anuais — Agregado 6579):** `https://servicodados.ibge.gov.br/api/v3/agregados/6579/periodos/{ano}/variaveis/9324?localidades=N6[{codigoIbge}]`
- **URL (Censo Demográfico 2022 — Agregado 4714):** `https://servicodados.ibge.gov.br/api/v3/agregados/4714/periodos/2022/variaveis/93?localidades=N6[{codigoIbge}]`
- **Nível:** municipal (`N6`).
- **Exemplo real de resposta (`HTTP 200`, São Paulo 2024):**
  ```json
  [
    {
      "id": "9324",
      "variavel": "População residente estimada",
      "unidade": "Pessoas",
      "resultados": [
        {
          "series": [
            {
              "localidade": { "id": "3550308", "nivel": { "id": "N6", "nome": "Município" }, "nome": "São Paulo (SP)" },
              "serie": { "2024": "11895578" }
            }
          ]
        }
      ]
    }
  ]
  ```

---

## 3. Banco de Dados e Esquema Relacional

### Escolha do banco
- **Persistência em produção / nuvem:** **Cloud SQL (PostgreSQL)** gerenciado com **Drizzle ORM** (`src/db/schema.ts`, `src/db/index.ts`, `src/db/repository.ts`), preservando integridade referencial entre tabelas, suporte a valores monetários em `bigint` (centavos) e escala persistente entre reinícios.
- **Execução local offline:** **SQLite** (via módulo nativo `node:sqlite` do Node 22, `server/schema.sql` e `server/db.ts`) quando as variáveis `SQL_HOST`/`SQL_DB_NAME` de PostgreSQL não estiverem definidas no ambiente.

### Diagrama de tabelas (4 tabelas públicas e agregadas, relacionadas por PK e FK)

```
municipios (PK: codigo_ibge)
  ├──< populacao_anual (PK: id, FK: codigo_ibge -> municipios.codigo_ibge)
  ├──< coletas_cache   (PK: id, FK: codigo_ibge -> municipios.codigo_ibge)
  │       └──< transferencias_saude (PK: id, FK: coleta_id -> coletas_cache.id,
  │                                  FK: codigo_ibge -> municipios.codigo_ibge)
```

- Esquema PostgreSQL (Drizzle): [`src/db/schema.ts`](src/db/schema.ts).
- Script DDL SQLite local: [`server/schema.sql`](server/schema.sql) e seed [`server/seed.ts`](server/seed.ts) (`npm run db:seed`).

---

## 4. Como Rodar Localmente

1. **Requisitos:** Node.js `>= 22.14` (já inclui `node:sqlite` e suporte nativo a `.ts`).
2. **Instalar dependências:**
   ```bash
   npm install
   ```
3. **Configurar variáveis de ambiente (nunca commitar `.env`):**
   ```bash
   cp .env.example .env
   ```
   Edite `.env` e preencha `PORTAL_TRANSPARENCIA_KEY` com a chave gratuita obtida em `https://portaldatransparencia.gov.br/api-de-dados/cadastrar-email`.
4. **Popular o banco SQLite (opcional; o servidor também executa o seed na primeira inicialização):**
   ```bash
   npm run db:seed
   ```
5. **(Opcional) Capturar amostra real da API em `data/` com sua chave:**
   ```bash
   npx tsx scripts/capture-sample.ts 3550308 202401
   ```
6. **Rodar em modo desenvolvimento (Express + Vite na porta 3000):**
   ```bash
   npm run dev
   ```
7. **Rodar testes unitários e build de produção:**
   ```bash
   npm test
   npm run lint
   npm run build
   NODE_ENV=production npm start
   ```

---

## 5. Decisões de Arquitetura e Limitações Conhecidas

- **Chave protegida no servidor:** `PORTAL_TRANSPARENCIA_KEY` nunca é prefixada com `VITE_`, não aparece no bundle do navegador e nunca vai para o repositório (`.env*` está no `.gitignore`).
- **Cache de 24 horas e tratamento de limite (HTTP 429):** a API da CGU limita a 400 req/min (diurno) e 700 req/min (00h–06h). O servidor faz cache por `(codigo_ibge, ano)` por 24h no banco de dados (Cloud SQL PostgreSQL em nuvem ou SQLite localmente) e exibe mensagem amigável caso o limite seja atingido.
- **Filtro de Saúde no servidor:** o endpoint `/despesas/transferencias` não aceita parâmetro `funcao` na query; o servidor consulta os 12 meses (`AAAAMM`) e filtra `funcao.codigo === "10"` (Saúde).
- **População de 2022 e 2023:** o agregado `6579` do IBGE não possui os anos `2022` e `2023`. Para ambos os anos o sistema utiliza os dados oficiais do **Censo Demográfico 2022** (agregado `4714`, variável `93`), indicando a referência na interface.
- **Plano B (modo offline):** se `PORTAL_TRANSPARENCIA_KEY` estiver ausente ou a API externa falhar, o sistema utiliza as amostras reais do IBGE, as capturas reais armazenadas em `data/captura-real-amostras.json` e a contingência em `data/transferencias-sample.json`, exibindo o banner `"Dados de <data> (modo offline)"`.
- **Privacidade:** sem login, sem cookies de rastreio, sem analytics e sem coleta/armazenamento de dados pessoais.

---

> **Aviso:** Informativo. Não substitui atendimento de saúde. Emergência: SAMU 192.
