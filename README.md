# Painel do time (demonstração)

> **Código para avaliação.** Pode ser lido e executado localmente, só para avaliar o trabalho do autor. Não é permitido usar em outros projetos, distribuir ou vender. Veja [LICENSE](LICENSE).
>
> _Source available for evaluation only: you may read it and run it locally. See [LICENSE](LICENSE)._

**Demonstração no ar:** https://lucaseduardo.com/demos/team-dashboard/ · **Portfólio:** https://lucaseduardo.com

Demonstração de liderança técnica: entrega, capacidade e 1:1s de um time **fictício**.
A pergunta que ela responde: como o time está entregando, quem está acima da capacidade nesta semana e quais combinados de 1:1 seguem abertos.

> Todos os dados são fictícios e não representam pessoas ou empresas reais. As métricas descrevem o time; nenhuma tela ranqueia pessoas.

Telas: **Visão geral**, **Entrega** (4 medidas por período, com explicações e tabela alternativa), **Capacidade** (semana por pessoa, alocações editáveis, desfazer) e **1:1s** (notas e combinados, criação).

## Como rodar

Pré-requisitos: Node 22+, pnpm 10.34.9, Docker com Compose.

```bash
# Banco e API (MongoDB em 127.0.0.1:4732, API em 127.0.0.1:4730)
docker compose up -d --build
curl -s http://127.0.0.1:4730/api/health        # {"status":"ok"}

# Site estático (dados mock, padrão público)
./build-web.sh                                  # gera dist-web/
cd web && node e2e/serve.mjs                    # http://127.0.0.1:4731/demos/team-dashboard/

# Site apontando para a API real, em pasta separada
NEXT_PUBLIC_DATA=http NEXT_PUBLIC_API_BASE=http://127.0.0.1:4730/api OUT_DIR=$PWD/dist-web-http ./build-web.sh

# Reset dos dados fictícios (apaga edições feitas na API)
docker compose exec api node dist/seed-cli.js --reset

docker compose down -v                          # ao terminar (-v apaga só os dados de teste deste projeto)
```

Testes:

```bash
cd api && pnpm install && pnpm test             # API contra o MongoDB do compose
cd web && pnpm install && pnpm test             # contrato contra o mock
cd web && API_URL=http://127.0.0.1:4730/api pnpm exec vitest run test/contract.http.test.ts
cd web && CHROME_BIN=/caminho/do/chrome pnpm exec playwright test   # smoke no build mock (CHROME_BIN é opcional)
cd web && SITE_DIR=$PWD/../dist-web-http pnpm exec playwright test   # smoke no build HTTP, com a API no ar
```

## Arquitetura

- **`api/`**: Node 22, TypeScript estrito, Fastify, driver oficial do MongoDB, zod para validação de entrada.
  - Validação no banco (`$jsonSchema` em modo estrito) e índices únicos em `capacity(memberId, weekStart)` e `delivery(weekStart)`.
  - `weekStart` só aceita segundas-feiras reais (`2026-02-30` é recusado). `weeks` fica entre 4 e 26.
  - Projeto repetido na mesma alocação, projeto inexistente e membro inexistente são erros tipados (`duplicate_project`, `unknown_project`, 404).
  - Atualizações de alocação e de 1:1 são uma operação atômica no documento. Ids de combinados são gerados pelo servidor.
  - Consultas usam apenas valores literais já validados; parâmetros repetidos ou com operadores não viram filtro.
  - Erros em `application/problem+json`. Desligamento gracioso em SIGTERM/SIGINT.
  - Seed só em banco vazio, a partir de `contracts/fixtures/team-dashboard.json`. Reiniciar a API não apaga edições. O reset é explícito: `node dist/seed-cli.js --reset`.
  - `GET /api/context` devolve a semana atual, guardada pelo seed. A interface não usa a data do navegador.
- **`web/`**: Next.js (App Router) com `output: 'export'`, `basePath: /demos/team-dashboard` e `trailingSlash`. Sem server actions nem rotas dinâmicas: membro e semana vão na query string.
  - **Uma interface, dois adaptadores**: `MockRepo` (memória, mesmas regras da API) e `HttpRepo` (backend real). A escolha é feita no build por `NEXT_PUBLIC_DATA`.
  - Gráficos em SVG feito à mão, com um eixo só, rótulo direto no último ponto e tabela alternativa.
  - Idioma e paleta: o bootstrap de `packages/tokens/bootstrap.js` vai inline no `<head>`. O servidor sempre renderiza pt; a escolha salva é aplicada depois do mount, então não há aviso de hidratação.
- **`build-web.sh`** copia `palettes.css`, `bootstrap.js` e a fixture (só leitura) para dentro de `web/`, instala com `--frozen-lockfile`, exporta e gera `dist-web/`.

## Fontes

Fraunces (títulos) e Inter (texto e números), auto-hospedadas via `@fontsource-variable`, licença SIL Open Font License 1.1 (textos em `web/node_modules/@fontsource-variable/*/LICENSE`). Nada é carregado de CDN.

## Decisões de design

- **Visão geral** começa pelo texto que resume a tendência ("média de X itens nas últimas 4 semanas, contra Y nas 4 anteriores"), depois o gráfico. Capacidade mostra contagens e nomes, em ordem alfabética, nunca em ranking.
- **Capacidade** sinaliza excesso com três pistas: texto ("Acima em 8 h"), ícone (▲/▼/●) e uma faixa hachurada. A cor sozinha não carrega a informação.
- **Desfazer** reenvia a alocação anterior da pessoa naquela semana. Vale para a última alteração de cada pessoa nesta sessão.
- **Paletas**: só variáveis de `palettes.css`. `--control` para bordas, `--on-accent` sobre `--accent`. Não há série categórica, então a validação do skill `dataviz` não se aplica.
- **Métricas** de entrega têm explicação curta e tabela alternativa (`<details>`).

## O que é simulado

- A interface roda sem rede no build público: o mock vive em memória e recomeça a cada recarga da página.
- Os dados são a fixture: 7 pessoas, 4 projetos, 26 semanas de entrega, alocações e 14 1:1s.
- "Semana atual" vem de `currentWeek` da fixture, em ambos os modos. Nada depende da data real.

## Verificação realizada

- `api`: 25 testes de integração contra o MongoDB do compose, incluindo validação, erros tipados, atomicidade do 1:1 e idempotência do seed.
- `api`: 28 testes, incluindo contexto, seed só em banco vazio e reset explícito.
- `web`: contrato compartilhado (13 verificações com os schemas do YAML) passando contra o mock e contra a API real. Testes unitários de parâmetros de URL e mensagens de erro.
- Playwright: 22 cenários, nos builds mock e HTTP. Cobrem edição e desfazer, criar 1:1 e concluir combinado, troca de semana com edição aberta, query inválida, números por locale, gráfico por teclado, celular 360 px, três idiomas, console sem avisos e axe nas nove paletas.
- Capturas finais das quatro telas em 1280 e 360 px, nas paletas `navy-gold` (escura) e `ice-gold` (clara), em `docs/screenshots/`.

## Limitações conhecidas

- **A API não tem login.** É uma demonstração local, com portas só em 127.0.0.1. Um sistema real exigiria autenticação e perfis, porque notas de 1:1 são dados sensíveis.
- O MongoDB exige senha (de demonstração, no `docker-compose.yml`), e a API usa um usuário restrito ao próprio banco. Um volume criado antes dessa mudança não tem esses usuários: apague com `docker compose down -v`.
- Para visitantes en/es, a página fica oculta até o idioma ser aplicado (teto de 3 s). Sem JavaScript, ela aparece em pt.
- Ao salvar notas ou itens, a API substitui a lista de combinados inteira. Edições simultâneas da mesma reunião podem se sobrepor.
- Edições e combinados criados na API persistem no volume `portfolio-team_team-mongo`. Use `docker compose down -v` para apagá-los.
- Gráficos: leitura por cursor, toque e setas, com o valor em texto. Não há crosshair nem filtros além do período.
