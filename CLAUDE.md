# CLAUDE.md

> Ficheiro de contexto do projeto. Lido no início de cada sessão de trabalho com o Claude.
> Atualizado no fim de cada sessão. Nunca colocar aqui passwords, tokens, chaves de API ou connection strings reais.
>
> Objetivo deste ficheiro: qualquer sessão nova (mesmo noutra conta de Claude) consegue continuar o trabalho só a partir do repositório.

---

## 1. Visão geral

- **Nome:** TotoGraça
- **O que é:** PWA (app web instalável no telemóvel) de palpites tipo "totobola" para o clube **Águias da Graça** (ADAG — Associação Desportiva Águias da Graça Futebol Clube, última divisão distrital da AF Braga). Todas as semanas há uma jornada com os jogos da série; jogadores do plantel e adeptos apostam 1/X/2 em cada jogo; quem acertar **todos** os jogos é "Vencedor" da jornada. A app também gere as **multas e cotas do balneário** (plantel + equipa técnica) e as **cotas por jornada dos adeptos**.
- **Para quem:** jogadores do plantel (role `user`), adeptos que se registam na app (role `adepto`) e um único administrador (role `admin`, que não aposta, só gere).
- **Dono / utilizador principal:** Leonardo Freitas (leonardo@signa.pt), jogador do plantel. Perfil **não técnico**: guiar passo a passo em tudo o que for painel do Supabase/Vercel. Prefere receber SQL para correr ele próprio no SQL Editor do Supabase.
- **Estado:** **em produção** desde outubro de 2026, época 2026/2027 a decorrer (J1 fechou a 16/10/2026).
- **URL produção:** https://totograca.vercel.app
- **URL staging/teste:** não existe. Testes fazem-se em local (`npm run dev`, porta 3005) contra a **mesma** base de dados de produção (cuidado com dados de teste: apagar pela UI da app, linha a linha), ou sem tocar nela com o Supabase de mentira `app/scripts/fake-supabase.js` (§4).
- **Repo:** https://github.com/LeonardoFreitas3/TotoGraca (branch `main`; Vercel faz deploy automático de cada push).
- **Supabase:** um projeto (região EU). A URL (que contém o ref do projeto) e a anon key estão em `app/.env` (não versionado) e nas Environment Variables do Vercel; o Leonardo tem acesso ao painel.

## 2. Stack

| Camada | Tecnologia | Versão |
|---|---|---|
| Frontend | React + TypeScript, Vite, react-router-dom, vite-plugin-pwa (service worker `autoUpdate`, manifest) | React 19.2, Vite 8.1, TS 6.0, router 7.18, PWA plugin 1.3 |
| Backend | Não há backend próprio. A app fala diretamente com o Supabase (PostgREST + Auth) com a anon key; toda a lógica de permissões está em RLS e funções SQL `security definer` | supabase-js 2.108 |
| Base de dados | Supabase (PostgreSQL) — esquema em `supabase/*.sql`, aplicado manualmente no SQL Editor | — |
| Autenticação | Supabase Auth (email+password). Jogadores entram por **username** (`nome` ou `nome.apelido`), que a app converte em `username@totograca.local`; adeptos registam-se com email real. "Confirm email" está **desligado** | — |
| Alojamento / deploy | Vercel, projeto `totograca`, Root Directory = `app`, deploy automático por push no GitHub. `app/vercel.json` tem o rewrite SPA e headers de segurança | — |
| Armazenamento de ficheiros | Nenhum. PDF das multas é `window.print()` com CSS `@media print` (`.print-sheet` em `index.css`), sem biblioteca | — |
| Analytics | **Vercel Web Analytics**: `@vercel/analytics` 2.0, componente `<Analytics />` em `src/main.tsx` (pageviews automáticos, incluindo mudanças de rota do react-router). Sem cookies. Dados em Vercel → projeto `totograca` → Analytics, ou pela ferramenta MCP `aggregate_pageviews`. Só conta em produção | 2.0.1 |
| Serviços externos / APIs | **zerozero.pt** (scraping, sem API) para resultados automáticos — corre no PC do Leonardo, não no Vercel (zerozero devolve 403 a IPs cloud). Google Fonts (Hanken Grotesk + Material Symbols Outlined), Tabler Icons via CDN (só 3 ícones residuais). Cloudflare Turnstile opcional (desligado) | — |
| Ferramentas | Node 24, npm 11, oxlint 1.69 (`npm run lint`). Sem framework de testes: `node scripts/zz.check.mjs` (robô) e `node scripts/rows.check.mjs` (leitura por páginas) são os checks; para testar ecrãs e gravações sem tocar na BD há `scripts/fake-supabase.js` (§4) | — |

## 3. Estrutura do repositório

```
/
├── CLAUDE.md                     ← este ficheiro
├── .gitignore                    ← ignora .claude/, **/.env, **/.env.local, app/scripts/*.log
├── app/                          ← a aplicação (Root Directory no Vercel)
│   ├── .env.example              ← nomes das variáveis (sem valores)
│   ├── .env                      ← NÃO versionado: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (robô)
│   ├── index.html                ← fontes Google, Material Symbols, meta PWA/iOS
│   ├── vite.config.ts            ← porta 3005, host true (abrir no telemóvel na mesma rede), manifest PWA
│   ├── vercel.json               ← rewrite SPA + headers (nosniff, X-Frame DENY, Referrer, Permissions, HSTS)
│   ├── public/                   ← logo.jpg (emblema ADAG), icon-192.png, icon-512.png (maskable), favicon.svg, icons.svg
│   ├── scripts/                  ← robô de resultados (corre no PC, agendado no Windows) + checks e servidor de mentira para testes
│   │   ├── sync-results.mjs      ← lê jornadas fechadas sem resultado, vai ao zerozero, grava com a service key
│   │   ├── zz.js                 ← lógica pura: fetch da página da jornada, parser HTML, emparelhar equipas por nome (ZZ_EDICAO/ZZ_FASE aqui)
│   │   ├── zz.check.mjs          ← asserts do parser/emparelhamento (`node scripts/zz.check.mjs`)
│   │   ├── rows.check.mjs        ← asserts da leitura por páginas, `allRows` de `src/utils.ts` (`node scripts/rows.check.mjs`)
│   │   ├── fake-supabase.js      ← Supabase de mentira para testar a app em local SEM tocar na BD de produção (só dev, não vai no build; uso em §4)
│   │   └── sync-results.log      ← NÃO versionado; output das execuções agendadas
│   ├── prints/                   ← NÃO versionado (untracked): screenshots da app para divulgação (1-inicio, 2-taca, 3-vencedores)
│   └── src/
│       ├── main.tsx              ← BrowserRouter + App + <Analytics /> (Vercel Web Analytics)
│       ├── App.tsx               ← rotas; `Protected` (redireciona para /login; adminOnly)
│       ├── supabase.ts           ← createClient com as VITE_* (avisa na consola se faltarem)
│       ├── store.ts              ← TODA a camada de dados (cache local reativa + Supabase). Ver §7
│       ├── types.ts              ← tipos + constantes de produto (CURRENT_SEASON, CLUB_TEAM, FINE_TABLE, COTA_VALUE, ADEPTO_COTA, PRIZE, MBWAY_PHONE, PAY_HINT…)
│       ├── utils.ts              ← formatação de datas, countdown, `jornadaLabel` (número 0 = "Taça"), `allRows` (leitura página a página)
│       ├── index.css             ← design tokens (:root), shell da app, componentes, `.print-sheet` + @media print
│       ├── App.css               ← resíduo do template Vite (praticamente não usado)
│       ├── components/
│       │   ├── Layout.tsx        ← topbar (emblema, título, ícone de perfil com ponto vermelho se deve) + bottom nav (Jornada / Vencedores / Histórico ou Admin)
│       │   ├── JornadaPanel.tsx  ← ecrã da jornada: regras ("Como funciona"), avisos, jogos com PickSelector/PickReview, estado da gravação ("A guardar…", "N de M palpites guardados.", aviso por jogo se não gravar), vencedores, grelha
│       │   ├── Picks.tsx         ← PickSelector (botões V1/X/V2 com nomes das equipas) e PickReview (leitura, certo/errado)
│       │   ├── PicksGrid.tsx     ← tabela "Palpites de todos" (plantel) + "Palpites dos adeptos" (com coluna ADAG); admin vê sempre, outros após o fecho
│       │   ├── AdeptoTag.tsx     ← pastilha "Adepto" só visível ao admin (+ `adeptoSuffix`)
│       │   ├── InstallHint.tsx   ← overlay "como instalar no iPhone/Android"; `isStandalone()`
│       │   └── Crest.tsx         ← emblema
│       └── pages/
│           ├── Login.tsx         ← login por username/email; modo "Sou adepto, quero criar conta" (nome, email, pass ≥ 8); Turnstile opcional; link "Como instalar a app"
│           ├── Home.tsx          ← jornada da semana (JornadaPanel) + banner da última jornada terminada
│           ├── Jornadas.tsx      ← "Vencedores": classificação da época (nº de jornadas ganhas) + cartão por jornada com estado e vencedores
│           ├── JornadaView.tsx   ← /jornada/:id → JornadaPanel de uma jornada qualquer
│           ├── Historico.tsx     ← histórico do próprio (jogadores/adeptos; admin não tem)
│           ├── Perfil.tsx        ← username, dívida de multas/cotas (só role user), mudar nome, mudar password, sair
│           └── admin/
│               ├── Admin.tsx     ← /admin: CTA "Lançar resultados", stats, separadores Jornadas / Plantel / Adeptos / Equipas / Multas
│               ├── AdminJornada.tsx ← /admin/jornada/:id: resultados (grava no blur; se falhar, aviso por baixo do jogo), adiado, fecho das apostas, jogos (add/remove), apagar jornada
│               └── Multas.tsx    ← separador Multas: mês, lançar cota mensal a todos, nova multa (A–Q), lista por pessoa com "paga", folha de impressão (PDF)
├── supabase/                     ← SQL a correr À MÃO no SQL Editor (ordem em §5) + GUIA.md (criar projeto, contas, chaves)
└── docs/
    └── zerozero-robot.md         ← investigação/plano original do robô zerozero (parte já desatualizada: o robô corre no PC, não no Vercel)
```

**ATENÇÃO — repositório git aninhado:** existe `app/.git` (repo antigo com o mesmo remoto). Fazer **sempre** `git` a partir da raiz `C:\Projetos\totograca`. Nunca correr git dentro de `app/`.

`.claude/` está no `.gitignore`. O `.claude/launch.json` local tem esta configuração (recriar se faltar):
```json
{ "version": "0.0.1", "configurations": [ { "name": "totograca", "runtimeExecutable": "npm", "runtimeArgs": ["run", "dev"], "cwd": "app", "port": 3005 } ] }
```

## 4. Como correr localmente

```bash
# instalar dependências
cd app && npm install

# variáveis de ambiente necessárias em app/.env (só os NOMES, nunca os valores)
#   VITE_SUPABASE_URL           Supabase → Project Settings → API → Project URL
#   VITE_SUPABASE_ANON_KEY      Supabase → Project Settings → API → anon public
#   VITE_TURNSTILE_SITE_KEY     opcional; só com "Captcha protection" ligado no Supabase (está desligado)
#   SUPABASE_SERVICE_ROLE_KEY   só para o robô scripts/sync-results.mjs; NUNCA no cliente nem no git; nunca pedir o valor no chat

# correr (porta 3005, acessível no telemóvel pela mesma rede Wi-Fi)
npm run dev

# build de produção (tsc -b && vite build) e lint
npm run build
npm run lint

# testes (sem framework): parser + emparelhamento do robô, e leitura por páginas da app
node scripts/zz.check.mjs
node scripts/rows.check.mjs

# robô de resultados à mão (a partir de app/)
node scripts/sync-results.mjs --dry    # só mostra
node scripts/sync-results.mjs          # grava
```

**Testar ecrãs e gravações sem tocar na base de dados de produção** (Supabase de mentira, só em desenvolvimento):
1. `npm run dev` e abrir http://localhost:3005/login **sem sessão iniciada**.
2. Na consola do browser: `await import('/scripts/fake-supabase.js')`. A partir daí todos os pedidos ao Supabase (dados e login) são respondidos com dados inventados (22 contas, 12 jornadas, mais de 1000 palpites) e nada segue para o servidor real, até a página ser recarregada.
3. Entrar com qualquer nome e palavra-passe: `admin` entra como admin, qualquer outro como "Jogador Teste".
4. Simular problemas em `window.__fake.state`: `failReads = true` (leituras falham), `failWrites = 'network'` (sem rede) ou `'rls'` (recusado pelo servidor), `anon = true` (servidor responde vazio, como a um anónimo), `latency` (ms), `cap` (linhas por resposta). `state.alerts` guarda os textos dos `alert()`; `confirm()` responde sempre sim. `window.__fake.frame()` abre a app numa moldura para testar o arranque com sessão já guardada.
5. **Terminar sessão na app antes de recarregar** (a sessão falsa fica guardada no browser e não vale no servidor real). Depois de editar código, recarregar a página e voltar a importar (o HMR do Vite deixa cópias antigas do `store.ts` a correr).

Fluxo típico de desenvolvimento: editar → `npm run build` (apanha erros TS) → testar em local (com o servidor de mentira, ou contra a BD real com a conta admin/uma conta de teste) → commit na raiz → push (Vercel publica sozinho em ~1 min).

## 5. Deploy

- **Como é feito:** CI/CD do Vercel ligado ao GitHub. Cada push para `main` publica em https://totograca.vercel.app. Root Directory = `app`; build `npm run build`; output `dist/`.
- **Pipeline:** não há ficheiro de workflow. `app/vercel.json` só tem o rewrite `/(.*) → /index.html` (SPA, evita 404 ao recarregar) e os headers de segurança. Env vars no Vercel: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (e `VITE_TURNSTILE_SITE_KEY` se um dia se ligar o captcha) → depois de mudar variáveis é preciso **redeploy**.
- **Base de dados — não há migrações automáticas.** Alterações de esquema/policies/funções fazem-se com ficheiros em `supabase/` que o Leonardo cola no SQL Editor. Todos são idempotentes (seguro repetir). **Ordem histórica de aplicação** (tudo já corrido em produção):
  1. `schema.sql` — tabelas base, `is_admin()`, `match_deadline()`, trigger `handle_new_user`, RLS inicial, trigger `protect_profile_fields`
  2. `contas.sql` — primeiras contas (histórico)
  3. `admin-nao-aposta.sql` — policies de tips excluem o admin (substituído depois)
  4. `importar-epoca-2627.sql` — 14 equipas (sem a Águias), 30 jornadas (fecho sáb 09:00), 182 jogos (função `tid()`)
  5. `admin-username.sql` — admin entra com `admin` (email `admin@totograca.local`)
  6. `criar-jogadores.sql` — plantel com `username@totograca.local`, password inicial comum (está no próprio ficheiro; cada jogador muda-a em /perfil), status approved (padrão para criar novos jogadores)
  7. `correcoes.sql` — trigger de proteção role/status + deadlines para 09:00 hora de Lisboa
  8. `multas.sql` — tabela `fines` + `fines_own_read`
  9. `apostar-so-jornada-atual.sql` — `can_bet()` v1 + policies de tips passam a usar `can_bet`
  10. `equipa-tecnica.sql` — tabela `staff`; `fines.user_id` XOR `fines.staff_id`
  11. `adiados.sql` — `matches.postponed`
  12. `cota-para-apostar.sql` — role `adepto` (default), `adepto_contacts()`, `fines.jornada_id`, `can_bet()` v2
  13. `adeptos-jogo-aguias.sql` — equipa Águias em `teams`, 28 jogos dela, `fans_only()`, `can_bet()` v3
  14. `adeptos-sem-taca.sql` — `can_bet()` v4 (Taça não bloqueia adeptos)
  15. `seguranca.sql` — `is_approved()`, policies por conta ativa, `can_bet()` v5 (**versão final em vigor**), `delete_user()`, nome ≤ 40, revokes
  - `exemplo-jornadas.sql` / `apagar-exemplos.sql` — só para dados de exemplo (não usar em produção; o `apagar-exemplos` apaga TODA a época 2026/2027).
- **Cuidados:**
  - A `can_bet()` existe em 5 ficheiros; a que vale é a de `seguranca.sql`. Qualquer alteração futura deve ser um ficheiro novo que a recrie por completo.
  - DDL e policies só pelo SQL Editor (o Leonardo). Correções de **dados** podem ser feitas via REST com a service key (PATCH/insert/delete pontuais); `DELETE` em massa via REST é bloqueado — apagar pela UI.
  - O Supabase corta cada resposta a um máximo de linhas (definição "Max rows" da Data API no painel: 1000 por omissão, **subida para 10000 pelo Leonardo a 21/12/2026**). A app lê tudo página a página (`table()` em `store.ts`, ver §7) e não depende desse valor; qualquer leitura nova tem de passar por aí, nunca um `select('*')` solto.
  - Service worker `autoUpdate`: os telemóveis só mostram a versão nova na **segunda** abertura depois do deploy (a primeira descarrega-a em segundo plano; não há recarga automática). Depois de publicar uma correção, pedir para fechar e abrir a app duas vezes.
  - **Confirmar sempre que o deploy aconteceu.** Em 21/12/2026 o push do commit `5323cbe` não disparou o deploy automático (GitHub e Vercel sem avarias anunciadas, ligação Git do projeto ativa) e a produção ficou na versão antiga até o deployment ser criado à mão (caso isolado: o push seguinte, 10 minutos depois, disparou em segundos). Depois de cada push: ver se o `index-*.js` referido em https://totograca.vercel.app/ tem o mesmo nome que sai do `npm run build` local (`app/dist/assets/`; mesmo nome = mesmo código). Se ao fim de ~3 min não mudou, criar o deployment de produção pelo conector MCP do Vercel (`create_deployment` com `gitSource` do tipo github: org `LeonardoFreitas3`, repo `TotoGraca`, ref `main`, sha do commit; `target: production`; projeto `totograca`) ou no painel Vercel → projeto → Deployments → Create Deployment.
  - Vercel/Cloud não chega ao zerozero (403) nem à FPF (Cloudflare) → o robô fica no PC.

## 6. Modelo de dados

Modelos TS em `app/src/types.ts`; mapeamento snake_case → camelCase feito em `fetchAll()` no `store.ts`. Esquema SQL em `supabase/schema.sql` + ficheiros incrementais.

| Entidade | Campos principais | Relações / notas |
|---|---|---|
| `profiles` (User) | `id` (= auth.users.id), `name` (≤ 40), `role` ∈ admin/user/adepto (default `adepto`), `status` ∈ pending/approved/rejected (default `pending`), `created_at` | Criado por trigger `handle_new_user` ao criar login (nome vem de `raw_user_meta_data.name`). Trigger `protect_profile_fields`: só admin muda role/status. Pode existir coluna `birthday` sem uso. Email **nunca** sai para a app exceto via `adepto_contacts()` (só admin) |
| `teams` | `id`, `name`, `season` | `season = '2026/2027'` para a série; `season = 'Taça'` para os 13 adversários da Taça (não aparecem na lista de equipas, `listTeams` filtra por época; `teamName` procura em todas; **não apagar**, os jogos da Taça referenciam-nas). A **Águias da Graça** existe em `teams` só para o jogo dos adeptos |
| `jornadas` | `id`, `number`, `season`, `deadline` (timestamptz, fecho das apostas) | `number = 0` → **Taça** (`jornadaLabel`). Fecho por norma **sábado 09:00 Lisboa**; exceções: J1 sexta 16/10/2026 09:00 (Águias jogou à sexta), J28 quinta 27/05/2027 09:00. Listadas ascendente 1→30 |
| `matches` | `id`, `jornada_id`, `home_team_id`, `away_team_id`, `home_score`, `away_score` (null = sem resultado), `postponed` (bool), `created_at` | Ordem fixa `order(created_at).order(id)` para "Jogo N" não mudar. Jogo com a Águias = "só adeptos" (`fans_only()` / `isFansOnly`); jogadores não o veem nem conta na chave deles. Adiado não conta e o robô ignora-o |
| `tips` | `id`, `user_id`, `match_id`, `pick` ∈ V1/X/V2 | `unique(user_id, match_id)`; upsert. RLS: próprio sempre; dos outros só após `match_deadline` e para contas ativas; inserir/alterar só se `can_bet(match_id)` e não admin |
| `fines` | `id`, `user_id` **ou** `staff_id` (exatamente um), `code`, `amount` numeric(6,2), `date`, `paid`, `jornada_id` (só code JORNADA), `created_at` | `code`: `A`..`R` (catálogo `FINE_TABLE`; `R` = almoço antes do jogo, 5 €), `COTA` (cota mensal 5 €, uma linha por pessoa por mês, data `YYYY-MM-01`), `JORNADA` (cota de 2 € do adepto, criada já paga pelo admin). RLS: admin tudo; cada um lê as suas |
| `staff` | `id`, `name` | Equipa técnica **sem conta**: só para multas/cotas. RLS só admin. Nomes iniciais: Mister Zequinha, Mister Edu Pinto, Mister Mauro, Dir. Desp. Artur Borges |

Funções SQL (`security definer`): `is_admin()`, `is_approved()` (approved ou admin), `match_deadline(m)`, `fans_only(m)`, `can_bet(m)` (regra completa de aposta, ver §7), `tid(name, season)`, `adepto_contacts()` (emails, só admin), `delete_user(uid)` (admin apaga `auth.users`, cascade apaga perfil/palpites/cotas; não apaga admin).

**Regra `can_bet(m)` em vigor (seguranca.sql):** conta `approved` **e** jornada ainda aberta **e** é a primeira jornada aberta da época (para adeptos a Taça não conta como anterior) **e** (se adepto: jornada ≠ 0 e tem linha `fines` JORNADA paga para essa jornada; senão: o jogo não é o da Águias).

## 7. Convenções e regras

- **Língua:** toda a UI, comentários e commits em **português de Portugal**. Mensagens de commit **sem acentos** (padrão existente: "Aguias", "Taca", "Seguranca") e sem prefixo tipo feat/fix.
- **Nomes:** ficheiros de páginas/componentes em PascalCase (`JornadaPanel.tsx`); rotas em minúsculas (`/jornada/:id`, `/admin/jornada/:id`); BD em snake_case, TS em camelCase; constantes de produto em `types.ts` (nunca números mágicos na UI: usar `PRIZE`, `ADEPTO_COTA`, `COTA_VALUE`, `PAY_HINT`, `CLUB_FULL_NAME`…).
- **Organização do código / padrão do store:** `store.ts` é a única porta para o Supabase. Leituras são **síncronas da cache** (`listJornadas()`, `currentUser()`, `userScore()`…), escritas são `async` que gravam e voltam a ler (`loadAll(true)`); `useDB()` (useSyncExternalStore) força re-render. Recarga automática: `visibilitychange`, quando a rede volta (`online`), a cada 5 min, `emit` por minuto (countdown/fecho sem reload), e poll de 15 s enquanto um adepto espera pagamento/aprovação. A lógica de negócio espelha a do servidor (`canBet` ↔ `can_bet`, `cotaPaid`, `isFansOnly` ↔ `fans_only`): **mudar uma implica mudar a outra**.
- **Leitura e gravação (regras desde 21/12/2026, não desfazer):**
  - **Ler:** todas as tabelas passam por `table()` (`allRows` em `utils.ts`): página a página, ordem estável a acabar no `id`, total pedido só na 1.ª página. `fetchAll()` só mexe na cache se a leitura correr bem do princípio ao fim; se falhar fica o que estava (uma falha de rede nunca esvazia o ecrã). `loadAll()` faz uma leitura de cada vez; depois de uma escrita (`loadAll(true)`) a leitura que já ia a caminho não é usada e repete-se, para o ecrã nunca andar para trás.
  - Jogadores só pedem as 6 tabelas comuns; `staff` e `adepto_contacts()` só o admin pede (o servidor só os dá a ele).
  - Perfil próprio em falta na leitura: se vieram equipas, a conta foi apagada → sair; se veio tudo vazio, o pedido seguiu sem sessão (o servidor não mostra nada a anónimos) → não fazer nada, fica para a próxima leitura.
  - Abrir a app sem rede: fica em "A ligar…" e tenta de 3 em 3 s. Quem tem sessão nunca é mandado para o login por falta de rede.
  - **Palpites (`setTip`) e resultados (`setMatchScore`)** seguem para o servidor um de cada vez e por ordem (`emOrdem`). Palpite confirmado entra logo na cache (não depende da releitura); se falhar, o erro volta de imediato, sem esperar pela releitura (o supabase-js repete sozinho as leituras falhadas durante ~7 s). No ecrã (`JornadaPanel`): a escolha aparece logo, "A guardar…", depois "N de M palpites guardados."; se não gravar, o botão volta atrás e aparece o aviso por baixo do jogo. Só conta a resposta do último toque em cada jogo.
  - **Escritas do admin** passam por `write()`: `alert('Não gravou: …')` se falhar; se gravou mas a releitura falhou, avisa para não repetir (senão lançava em duplicado).
  - `setMatchScore` devolve o motivo e o aviso aparece por baixo do jogo, **nunca com `alert`**: é chamado no `onBlur`, e um alert tira o foco ao campo, o que dispara outra gravação e outro alert, em cadeia.
- **Estilo / UI:** mobile-first (telemóvel em modo retrato), tokens em `:root` de `index.css` (`--black`, `--white`, `--yellow #fdd000`, `--green`, `--red`, `--muted`…). Visual: **branco dominante, preto na estrutura, amarelo só em detalhes** (botões `btn-yellow`, badges, pastilha Adepto). Fonte Hanken Grotesk; ícones Material Symbols (`<span className="material-symbols-outlined">nome</span>`, `ms-fill` para preenchido). Reutilizar classes existentes: `card`, `card-title`, `list-item`, `badge badge-{green,grey,yellow,red}`, `notice`, `empty`, `btn btn-{yellow,ghost,danger,sm}`, `icon-only`, `spread`, `row`, `bento`/`stat`, `admin-cta`, `pgrid`, `print-sheet`. Nada de CSS-in-JS nem bibliotecas de UI.
- **Estilo de código (ponytail):** solução mais curta que funciona; sem abstrações especulativas, sem dependências novas (stdlib/plataforma primeiro); simplificações deliberadas marcadas com comentário `// ponytail: …` que diz o teto e o upgrade. Comentários explicam o "porquê", nunca histórico de alterações.
- **Regras de produto a respeitar sempre:**
  - Admin **não aposta** nem tem histórico; só gere. Só existe um admin (username `admin`).
  - Palpites só V1/X/V2; guardam-se automaticamente; alteráveis até ao fecho. Só se aposta na **jornada da semana** (primeira ainda aberta). Fecho validado no servidor (RLS), não só na UI.
  - Vencedor = acertou **todos** os jogos que contam (sem adiados, sem jogo da Águias para jogadores). Classificação da época = nº de jornadas ganhas. Prémio **25 €** por jornada, levantado na ADAG. Nos textos diz-se "Vencedor" (não "chave certa") desde 12/10/2026.
  - Jogadores (plantel) **nunca** veem o jogo da Águias; adeptos apostam nele (coluna "ADAG" na grelha). Adeptos **não** jogam a Taça (número 0) e enquanto a Taça está aberta já apostam na J1.
  - Adeptos: registam-se sozinhos (nome, email, pass ≥ 8), entram logo; sem a cota da jornada paga só veem "Como funciona" + aviso; cota **2 € por jornada**, "em mão ou por MBWay 912 501 015" (nunca dizer "só MBWay"); o admin marca a checkbox em Admin → Adeptos e o **1.º pagamento aprova a conta**; a app apanha a mudança em ≤ 15 s.
  - Plantel + equipa técnica: cota mensal **5 €** lançada a todos num clique (Admin → Multas), multas A–Q do catálogo; regra do clube: pagas na 1.ª quarta-feira após o salário, senão o total do mês dobra (**o dobro não é automatizado**). Equipa técnica não tem conta.
  - Novos jogadores do plantel: **só por SQL** no padrão de `criar-jogadores.sql` (username = primeiro nome se único, senão `nome.apelido`; password inicial igual à do ficheiro; approved). Não há registo de jogadores na app.
  - Emails **nunca** aparecem na app (exceção: admin vê o email dos adeptos no separador Adeptos).
  - Datas/horas em Europe/Lisbon; fecho padrão `nextSaturday9()`.
- **Coisas a NÃO fazer:**
  - Não pedir no chat passwords, service keys ou tokens; não gerar ficheiros com listas de passwords (bloqueado). A service key está em `app/.env` e usa-se de lá.
  - Não correr git dentro de `app/` (repo aninhado). Não commitar `.env`, `.env.local`, `dist/`, `app/prints/`, logs.
  - Não adicionar dependências sem necessidade real; não trocar `window.print()` por lib de PDF.
  - Não reintroduzir: registo de jogadores na app, aprovação separada de adeptos, aniversários, contas para a equipa técnica, cartão de cotas dos adeptos no Início, etiqueta "Só adeptos" — tudo já foi tentado e retirado a pedido.
  - Não apagar as equipas com `season = 'Taça'` nem a equipa "Águias da Graça".
  - Não mudar `CURRENT_SEASON`, `ZZ_EDICAO`/`ZZ_FASE` a meio da época.
  - Não usar o Vercel/Cloud para chegar ao zerozero (403).

## 8. Decisões tomadas

| Data | Decisão | Motivo |
|---|---|---|
| 2026-06-26 | PWA (Vite+React+TS) em vez de app de loja; Supabase como backend sem servidor próprio | Instalável pelo browser, custo zero, RLS faz as permissões |
| 2026-06-29 | Admin não aposta nem vê histórico (UI + RLS) | Quem lança resultados não deve concorrer; evita conflito de interesses |
| 2026-06-29 | Águias da Graça nunca entra nos jogos a apostar pelo plantel | Jogadores não apostam no próprio jogo |
| 2026-06-30 | Layout "Stitch": Hanken Grotesk, preto/branco/amarelo, top bar + bottom nav; "Vencedores" por jornada em vez de leaderboard de pontos | Pontuação é tudo-ou-nada, ranking de pontos não fazia sentido |
| 2026-06-29 | Robô zerozero: sem API, scraping por `edition.php?id_edicao&fase&jornada_in=N`, pausa 1,2 s, emparelhar por nomes | Único dado disponível; emparelhar por equipas é robusto a renumerações |
| 2026-10-01 | Importação da época 2026/27 via SQL gerado (`id_edicao=226029`, `fase=250699`) | Calendário saiu; 30 jornadas, 14 equipas, 182 jogos sem a Águias |
| 2026-10-01 | Login por username (`nome.apelido@totograca.local` interno), nunca emails visíveis; página /perfil | Pedido explícito do Leonardo |
| 2026-10-01 | Fecho às 09:00 hora de Lisboa validado no servidor (`match_deadline`) | Antes estava 09:00 UTC |
| 2026-10-02 | Robô corre no PC (Tarefa Agendada Windows) e não no Vercel | zerozero devolve 403 a IPs cloud; FPF tem Cloudflare |
| 2026-10-08 | Multas/cotas na app: tabela `fines`, catálogo A–Q, cota mensal 5 € para todos, PDF por impressão | Substitui o Excel do delegado |
| 2026-10-08 | Equipa técnica SEM conta (tabela `staff`), só multas/cotas | "Não deve apostar" |
| 2026-10-08 | Registo de contas retirado; só admin cria jogadores por SQL | Controlo do plantel |
| 2026-10-08 | Só se aposta na jornada da semana (`can_bet`) | Evitar apostar em jornadas futuras |
| 2026-10-08 | Jogo adiado (`postponed`) não conta; aniversários retirados | Pedido do Leonardo ("para já") |
| 2026-10-08 | `matches` com ORDER BY fixo (created_at, id) | Bug: "Jogo N" trocava após updates |
| 2026-10-09 | Taça AF Braga = jornada `number 0`; adversários com `season='Taça'` | Conta para a classificação; não poluir a lista de equipas |
| 2026-10-09 | Usernames só primeiro nome quando único | Mais simples para os jogadores |
| 2026-10-09 | Novo papel `adepto`: registo aberto, cota 2 €/jornada em mão ou MBWay, sem Taça, aposta também no jogo da Águias, prémio 25 € | Alargar o jogo aos adeptos do clube |
| 2026-10-09 | Sem aprovação separada: 1.º pagamento aprova; "Confirm email" desligado | Menos fricção; o pagamento já é o filtro |
| 2026-10-09 | Grelha: tabela do plantel + tabela separada dos adeptos (com ADAG); etiqueta "Adepto" só para o admin na classificação/vencedores | Admin precisa de saber a quem pagar os 25 € |
| 2026-10-09 | `seguranca.sql`: RLS por conta ativa, `delete_user` apaga o login, Turnstile opcional, headers no Vercel | Registo aberto ao público |
| 2026-10-09 | J1 fecha sexta 16/10 09:00; J28 quinta 27/05/2027 | Dias reais dos jogos |
| 2026-10-12 | Texto "chave certa" → "Vencedor" em toda a app | Pedido do Leonardo |
| 2026-10-26 | Tarefa agendada do robô passa de segunda 13:00 para **segunda 08:30** | Resultados prontos de manhã |
| 2026-10-26 | Vercel Web Analytics com `@vercel/analytics` (sem Speed Insights) | Saber quantos usam a app, em que páginas e dispositivos; até aqui não havia nenhum dado |
| 2026-12-21 | Todas as tabelas lidas página a página (`table()`/`allRows`) | O Supabase corta cada resposta a 1000 linhas; quando `tips` passou as 1000 (1075), os 75 palpites mais recentes deixaram de chegar ao ecrã e parecia que as apostas não guardavam |
| 2026-12-21 | Gravação sempre à vista: "A guardar…", "N de M palpites guardados.", aviso por jogo; avisos em todas as escritas do admin; uma leitura falhada nunca esvazia o ecrã | Antes, um palpite que não gravava (ou não aparecia) falhava calado |
| 2026-12-21 | Supabase de mentira (`scripts/fake-supabase.js`) para testar em local | Não há staging e os testes não devem escrever na BD de produção; também permite simular falhas de rede |

Aviso dado e aceite (09/10/2026): apostas a dinheiro com prémio podem configurar apostas mútuas (Santa Casa); o Leonardo decidiu avançar na mesma.

## 9. Estado atual

Tudo abaixo está feito e publicado (histórico em §13).

- [x] Login por username, perfil (nome, password, sair), link "Como instalar a app no telemóvel"
- [x] Jornada da semana com apostas 1/X/2, countdown, fecho no servidor, banner da última jornada terminada
- [x] Vencedores: classificação da época + vencedores por jornada; Histórico pessoal
- [x] Grelha de palpites (plantel + adeptos) após o fecho; admin sempre
- [x] Admin: lançar resultados (com adiado), fecho das apostas, jogos, equipas, Plantel (+ equipa técnica), Adeptos (cota por jornada, 1.º pagamento aprova, apagar), Multas (mês, cota mensal, A–Q, pago, PDF)
- [x] Adeptos: registo, "Como funciona", cota 2 €/jornada, jogo da Águias, sem Taça
- [x] Taça (jornada 0) criada com 13 jogos; época 2026/27 importada (30 jornadas, 182 jogos + 28 da Águias)
- [x] Robô de resultados no PC: `sync-results.mjs`, Tarefa Agendada Windows "TotoGraca - resultados" (segundas 08:30, StartWhenAvailable, `cmd /c cd /d C:\Projetos\totograca\app && node scripts\sync-results.mjs >> scripts\sync-results.log 2>&1`). Última execução confirmada: 21/12/2026 08:30, gravou os 7 resultados da J9
- [x] Segurança: RLS por conta ativa, `delete_user`, headers Vercel, nome ≤ 40, pass ≥ 8 no registo
- [x] PWA: manifest, ícones 192/512 maskable com o emblema ADAG, service worker autoUpdate, InstallHint
- [x] Todos os SQL de `supabase/` corridos em produção (ordem em §5)
- [x] Vercel Web Analytics instalado no código (26/10/2026, commit 7abf809). Antes disso não há dados: a consulta de 26/09 a 26/10/2026 veio vazia
- [x] Multas: opção `R` "Almoço antes do jogo" lançada a vários de uma vez (07/12/2026)
- [x] Leitura por páginas + gravação à vista ("A guardar…", "N de M palpites guardados.", avisos quando não grava), publicado a 21/12/2026; "Max rows" do Supabase em 10000 desde o mesmo dia

Dados em 21/12/2026: 22 jogadores + admin, nenhum adepto registado; J0–J9 fechadas e com resultados, ninguém acertou tudo ainda (sem vencedores); J10 aberta até sábado 09/01/2027 09:00; `tips` com 1081 linhas.

## 10. Em curso

- **Tarefa:** correção do "apostei e não guardou" (21/12/2026). Causa: o Supabase corta cada resposta a 1000 linhas e a tabela `tips` tinha 1075, por isso os 75 palpites mais recentes (61 da J9 + os 14 da J10) deixaram de chegar ao ecrã de toda a gente desde o fecho da J9 (19/12/2026 09:00). **Nenhuma aposta se perdeu**: estavam todas na BD, só não apareciam. O código está corrigido e testado em local (build, lint, os dois checks; no Supabase de mentira, com falhas de rede simuladas: jogador, adepto, perfil e todas as operações do admin; e leitura da BD real só em leitura: 1075 de 1075). **Publicado a 21/12/2026** com o OK do Leonardo, que no mesmo dia subiu o "Max rows" do Supabase para 10000 (confirmado: um pedido simples a `tips` passou a devolver as 1075 linhas, o que resolve também os telemóveis ainda com a versão antiga). Commit `5323cbe`; o push não disparou o deploy automático, por isso o deployment de produção foi criado à mão a partir desse commit (§5). Verificado depois: a produção serve um bundle byte a byte igual ao build testado em local, a página de login abre sem erros e o service worker regista-se e guarda os ficheiros novos (num Chromium normal). **Teste com conta real (21/12/2026, 10:25):** o Leonardo apostou os 6 jogos da J10 no telemóvel e os 6 palpites ficaram na BD, sem duplicados (`tips` passou de 1075 para 1081); ao fechar e reabrir a app os 6 aparecem marcados (confirmado por ele), que era o que falhava antes.
- **Ficheiros envolvidos:** `app/src/store.ts`, `app/src/utils.ts`, `app/src/components/JornadaPanel.tsx`, `app/src/pages/admin/AdminJornada.tsx`, `app/src/pages/admin/Multas.tsx`, `app/scripts/rows.check.mjs`, `app/scripts/fake-supabase.js`, este `CLAUDE.md`.
- **Falta:**
  1. Pedir aos jogadores para fechar e abrir a app duas vezes e confirmarem os palpites da J10, que fecha sábado 09/01/2027 09:00. Em 21/12, depois da correção: o Leonardo com 6/6; Pedro Lima 5, Gonçalo Francisco 4, Tiago Borges 3, Aimar 1 e Leandro Fernandes 1 (todos de antes da correção); os outros 16 jogadores sem nenhum.
  2. Existe uma "Jornada 31" vazia (fecho 12/12/2026, sem jogos), criada por engano no botão "Nova jornada". Não estraga nada; apaga-se em Admin → Jornadas → Jornada 31 → "Apagar jornada" se o Leonardo confirmar.

## 11. Próximos passos

1. Acompanhar a época: verificar semanalmente que o robô preenche os resultados (segunda de manhã) e que os vencedores aparecem; corrigir emparelhamentos de nomes em `zz.js` (`STOP`, `similarity`) se algum jogo ficar "sem resultado ainda".
2. Se vierem mais eliminatórias da Taça a meio da época: hoje só há um número 0. Plano: coluna `jornadas.name` + ordenar por `deadline` (cliente `listJornadas`, SQL `can_bet` usa `number`); ver comentário `ponytail:` em `utils.ts`.
3. Pendentes no painel Supabase (só o Leonardo pode): Authentication → Email → Minimum password length = 8; "Allow anonymous sign-ins" desligado; rate limit de sign-ups se houver abuso; Turnstile (Captcha protection + `VITE_TURNSTILE_SITE_KEY` no Vercel + redeploy) só se aparecerem registos a brincar.
4. Nova época (verão 2027): descobrir `id_edicao`/`fase` no zerozero (perfil /equipa/aguias-da-graca/3678), atualizar `ZZ_EDICAO`/`ZZ_FASE` em `zz.js` e `CURRENT_SEASON` em `types.ts`, gerar novo `importar-epoca-XXYY.sql` (parser em `docs/zerozero-robot.md`), rever plantel (`criar-jogadores.sql`) e equipa técnica.
5. Opcional/ideias já faladas mas não pedidas: automatizar o "dobro" das multas; jantar na última quarta do mês (25 €/pessoa) que estava no Excel do delegado; aniversários (retirados "para já").
6. Quando a app começar a demorar a abrir (várias épocas de palpites): deixar de ler todas as épocas a cada atualização, filtrando por época no servidor ou passando o cálculo dos vencedores para uma função SQL (comentário `ponytail:` em `store.ts`).

## 12. Problemas conhecidos / dívida técnica

| Problema | Onde | Prioridade |
|---|---|---|
| Repo git aninhado `app/.git` com o mesmo remoto — risco de commits no sítio errado | `app/.git` | Média (apagar a pasta `app/.git` quando o Leonardo confirmar; até lá, git só na raiz) |
| Robô depende do PC do Leonardo estar ligado à segunda; sem alerta se falhar | Tarefa Agendada Windows + `sync-results.log` | Média |
| Scraping do zerozero pode partir se o HTML mudar; `fetchJornadaPage(n)` traz N e N+1 e o script pede N-1 e N para cobrir desvios | `app/scripts/zz.js` | Baixa |
| `can_bet()` duplicada em 5 ficheiros SQL (histórico); a válida é a de `seguranca.sql` | `supabase/*.sql` | Baixa (documentado em §5) |
| `changePassword` exige ≥ 6 mas o registo exige ≥ 8; Supabase pode ainda estar com mínimo 6 no painel | `store.ts`, painel Supabase | Baixa |
| `importar-epoca-2627.sql` está gravado com BOM UTF-8 (funciona no SQL Editor; pode mostrar lixo em alguns editores) | `supabase/importar-epoca-2627.sql` | Baixa |
| 3 ícones Tabler residuais (`ti ti-loader-2`, `ti ti-ballpen`, `ti ti-arrow-left`) obrigam a carregar o CSS da Tabler por CDN; o resto usa Material Symbols | `App.tsx`, `Home.tsx`, `JornadaView.tsx`, `index.html` | Baixa |
| `docs/zerozero-robot.md` descreve a arquitetura Vercel Cron que foi abandonada (a parte do parser continua válida) | `docs/zerozero-robot.md` | Baixa |
| `app/README.md` é o template do Vite; `App.css` e `assets/react.svg|vite.svg|hero.png` são resíduos | `app/` | Baixa |
| Coluna `profiles.birthday` pode existir na BD sem uso | Supabase | Baixa |
| Teste em local contra o servidor real usa a BD de produção; não há ambiente de staging. Alternativa sem tocar na BD: `scripts/fake-supabase.js` (imita só o essencial do PostgREST e das regras RLS; não substitui um teste com conta real) | — | Aceite |
| "Nova jornada" cria logo a jornada seguinte sem pedir confirmação (foi assim que apareceu uma "Jornada 31" vazia) | `Admin.tsx` | Baixa |
| A app lê todas as tabelas inteiras, de todas as épocas, a cada atualização (hoje ~1100 palpites, 2 pedidos) | `store.ts` (`table`) | Baixa (ver §11.6) |
| PWA: a versão nova só entra na 2.ª abertura depois do deploy (o registo do service worker não recarrega a página) | `vite.config.ts` | Baixa |
| Campos do resultado guardam o valor local: se o robô gravar o resultado com a página do admin aberta, os campos só mostram o valor novo ao sair e voltar à página | `AdminJornada.tsx` (`ScoreRow`) | Baixa |
| Ao acrescentar equipa técnica ou equipa, o campo limpa-se mesmo que a gravação falhe (aparece o aviso, mas é preciso escrever o nome outra vez) | `Admin.tsx` | Baixa |
| Adepto que ainda nunca pagou (conta `pending`) só recebe do servidor o seu próprio perfil, por isso o banner da última jornada e a página Vencedores dizem-lhe "Ninguém venceu" mesmo que alguém tenha vencido. Hoje não afeta ninguém (sem adeptos, sem vencedores). Correção possível: não mostrar essas frases a contas por aprovar | `Home.tsx` (`LastJornada`), `Jornadas.tsx` | Baixa |
| O deploy automático do Vercel falhou uma vez: o push do commit `5323cbe` (21/12/2026) não disparou nada, e o push seguinte, 10 minutos depois, disparou em segundos (causa por apurar; os anteriores sempre dispararam em menos de 2 min). Confirmar a produção depois de cada push e, se for preciso, criar o deployment à mão (§5) | Vercel ↔ GitHub | Baixa |
| No browser embutido do Claude (painel Browser da app) o service worker não se regista ("An unknown error occurred when fetching the script"): é limitação desse browser, não do site. Para testar a PWA usar um Chrome/Edge normal | ambiente de trabalho | Informação |
| O PC tem mais de uma conta GitHub guardada no gestor de credenciais do Git (desde 21/12/2026). Sem conta indicada, um `git push` abre a janela "Select an account" e, numa sessão do Claude (sem ninguém para clicar), fica parado sem dizer nada. Resolvido neste clone a 21/12/2026 com o OK do Leonardo: a conta dona do repositório ficou fixada na configuração local do Git (`git config credential.https://github.com.username LeonardoFreitas3`, na raiz; fica em `.git/config`, que não é versionado, por isso um clone novo precisa do mesmo comando). Se um push voltar a ficar parado, cancelar e repetir com `GCM_INTERACTIVE=never git -c credential.username=LeonardoFreitas3 push origin main` (no Bash; assim falha logo em vez de ficar à espera) | ambiente de trabalho | Informação |
| O conector MCP do Supabase usado nas sessões do Claude está ligado a outra conta (não vê este projeto): ler/corrigir dados faz-se por REST com as chaves de `app/.env` | ambiente de trabalho | Informação |

## 13. Registo de sessões

| Data | Resumo |
|---|---|
| 2026-06-25/26 | Arranque: PWA Vite+React+TS, store ligado ao Supabase, esquema com RLS e fecho ao sábado |
| 2026-06-29/30 | Admin só gere; Águias fora dos jogos; layout preto/branco/amarelo; investigação do robô zerozero (`docs/zerozero-robot.md`) |
| 2026-10-01 | Época 2026/27 importada do zerozero; login por username; perfil; admin redesenhado; ícones PWA; correções (hora de Lisboa, proteção role/status); robô v1 |
| 2026-10-02 | Robô passa a correr no PC (Vercel bloqueado pelo zerozero); plantel atualizado (21 jogadores) |
| 2026-10-08 | Multas e cotas (tabela, catálogo A–Q, cota mensal 5 €, PDF), equipa técnica sem conta, só jornada da semana, grelha de palpites, jogo adiado, classificação da época, registo retirado, ícones com o emblema ADAG; teste real completo (admin + conta `teste.app`); bug da ordem dos jogos corrigido |
| 2026-10-09 | Taça (jornada 0); usernames só primeiro nome; adeptos (registo, cota 2 €/jornada, jogo da Águias, sem Taça, 1.º pagamento aprova); separador Adeptos; `seguranca.sql`; etiqueta Adepto; grelha dos adeptos separada; J1 fecha sexta; link de instalação no login |
| 2026-10-12 | "chave certa" → "Vencedor" nos textos; prints da app para divulgação (`app/prints/`, não versionado) |
| 2026-10-26 | Tarefa agendada do robô para segundas 08:30; criado este CLAUDE.md com todo o contexto do projeto; instalado Vercel Web Analytics (`@vercel/analytics`), sem dados anteriores |
| 2026-12-07 | Multas: nova opção `R` "Almoço antes do jogo" (5 €, `ALMOCO_CODE`) + cartão "Almoço antes do jogo" no separador Multas (data, Todos/Nenhum, marcar/desmarcar pessoa a pessoa, quem já o tem nesse dia aparece "Já lançado"); `addFine` passa a receber uma lista de pessoas |
| 2026-12-21 | Queixa "apostei e não guardou". Causa: o Supabase corta cada resposta a 1000 linhas e `tips` tinha 1075 → os 75 palpites mais recentes (J9 e J10) não chegavam ao ecrã; nada se perdeu na BD. Correção em `store.ts`/`utils.ts`: leitura por páginas, cache nunca apagada por uma leitura falhada, arranque sem rede fica em "A ligar…", palpites e resultados enviados por ordem, avisos em todas as escritas do admin; no ecrã da jornada: "A guardar…", "N de M palpites guardados." e aviso por jogo. Novos `scripts/rows.check.mjs` e `scripts/fake-supabase.js`. Testado em local (jogador, adepto, perfil e admin, com falhas de rede simuladas) e contra a BD real só em leitura. Publicado no mesmo dia (commit `5323cbe`; o push não disparou o deploy automático e o deployment foi criado à mão pelo conector do Vercel); o Leonardo subiu o "Max rows" do Supabase para 10000. Teste com a conta dele no telemóvel: 6 palpites da J10 gravados e visíveis ao reabrir a app |
