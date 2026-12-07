# Elite 360 System AI — API (`api/` + `lib/`)

Funções serverless (Vercel) do Elite 360: webhooks de WhatsApp e Instagram,
motor de governança de leads, alertas ao gestor e ações autenticadas
(status/conexão do WhatsApp, eventos e notificações).

## Layout (PR 11 — consolidação para o limite do plano Hobby)

O plano gratuito do Vercel só permite 12 funções serverless por deployment.
Por isso `api/` tem só 2 arquivos `.ts` (2 funções); os handlers moram em
`lib/server/handlers/` (um módulo por endpoint, com o mesmo código e o mesmo
comportamento) e o roteador distribui cada URL para o seu handler. As URLs
não mudam: o front continua chamando `/api/health`, `/api/llm` etc.

- `api/[...rota].ts` — roteador único de `/api/*` (catch-all): distribui o
  primeiro segmento do caminho para o handler (`health`, `llm`,
  `transcribe`, `fal`, `voz`, `tribunal`, `stock`, `canva-oauth`, `outliers`, `ad-library`,
  `google-oauth`, `google-reviews`, `google-calendar`, `ads-account`,
  `finder`, `subscription`, `trial`, `notify`, `cakto-webhook`,
  `agendamento`, `video`, `pesquisa`, `ponte-automacao`), o webhook
  do WhatsApp (`/api/whatsapp` e `/api/webhooks/whatsapp`) e o painel do
  WhatsApp (`/api/whatsapp/status|connect|disconnect|events`). Lê o corpo
  JSON à mão (bodyParser desativado, limite 6 MB) e NÃO lê o corpo na rota
  do webhook do Instagram, para não quebrar a validação da assinatura.
- `api/instagram.ts` — webhook do Instagram (Meta): verificação + directs e comentários.
- `lib/server/handlers/` — um módulo por endpoint: `health.ts` (diagnóstico
  do servidor, só booleans), `llm.ts` (escrita com IA multi-provedor, cota,
  custo e batalha de modelos), `video.ts` (provedores de vídeo: fal.ai e
  Runway), `pesquisa.ts` (leitura de site e de fontes citadas), `transcribe.ts`
  (transcrição Deepgram), `fal.ts` (arte por IA e vídeo com áudio),
  `voz.ts` (narração com IA), `tribunal.ts` (Tribunal de IAs),
  `stock.ts` (fotos gratuitas e sons), `canva-oauth.ts` (Canva por OAuth + criar design),
  `outliers.ts` (vídeos que viralizaram), `ad-library.ts` (Biblioteca de
  Anúncios), `google-oauth.ts` (conexão da conta Google por OAuth),
  `google-reviews.ts` (avaliações do Google), `google-calendar.ts` (agenda
  do Google), `ads-account.ts` (conta de anúncios, só leitura),
  `finder.ts` (verificação de fonte da Busca por dor), `subscription.ts`
  (consulta a assinatura da própria conta), `trial.ts` (ativa o teste de
  30 dias), `notify.ts` (alertas ao gestor e varredura agendada),
  `cakto-webhook.ts` (eventos de assinatura da Cakto),
  `whatsapp.ts` (webhook do WhatsApp) e `whatsapp-painel.ts` (ações
  autenticadas do WhatsApp: `status`, `connect`, `disconnect`, `events`).
- `api/google-tokens.sql` — tabela `elite_google_tokens` (token de renovação por login).
- `api/elite_webhooks.sql` — tabelas do Supabase usadas pela API.
- `api/subscriptions.sql` — tabela `elite_subscriptions` (assinaturas) e a
  migração única comentada (quem já tem conta fica vitalício).
- `api/uso-ia.sql` — tabela `elite_uso_ia` (medição de IA por cliente: cota e custo).
- `api/chaves-ia.sql` — tabela `elite_chaves_ia` (chave própria de IA do cliente, só no servidor).
- `lib/server/` — módulos compartilhados (`http`, `auth`, `store`, `wa`,
  `notify`, `google` — token OAuth do Google por login).
- `lib/governance-engine.ts` — motor de governança de leads (regras locais;
  refinamento por LLM é opcional).

O roteador (`api/[...rota].ts`) e o webhook do Instagram importam de
`../lib/...`. Os handlers (`lib/server/handlers/`) importam de `../...` e
de `../../governance-engine`. A pasta `lib/` fica na raiz do repositório.

## Variáveis de ambiente (sem valores — configure no projeto Vercel)

| Variável | Para quê |
| --- | --- |
| `SUPABASE_URL` | URL do projeto Supabase |
| `SUPABASE_KEY` | Chave de serviço do Supabase (só no servidor, nunca no front) |
| `SUPABASE_ANON_KEY` | Chave anônima (validação de sessão) |
| `WEBHOOK_SECRET` | Segredo HMAC dos webhooks (mínimo 16 caracteres) |
| `CAKTO_WEBHOOK_SECRET` | Segredo do webhook de assinatura da Cakto (configure o mesmo valor na URL do webhook dentro da Cakto) |
| `META_APP_SECRET` | Segredo do app Meta (assinatura do webhook do Instagram) |
| `META_AD_LIBRARY_TOKEN` | Chave centralizada da Biblioteca de Anúncios (uma só, serve todos os usuários; o usuário não precisa colar nada) |
| `GOOGLE_OAUTH_CLIENT_ID` | ID do cliente OAuth do Google (conexão da conta Google, avaliações + agenda) |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Segredo do cliente OAuth do Google (só no servidor, nunca no front) |
| `GOOGLE_PLACES_API_KEY` | Chave centralizada do Places (leitura rápida de até 5 avaliações; a chave do usuário é só opção avançada) |
| `IG_VERIFY_TOKEN` | Token de verificação do webhook do Instagram |
| `WA_API_URL` | URL base da Evolution API (WhatsApp) |
| `WA_API_KEY` | Chave da Evolution API |
| `META_ADS_APP_ID` | ID do aplicativo da Meta (conexão da conta de anúncios, só leitura) |
| `META_ADS_APP_SECRET` | Segredo do aplicativo da Meta (só no servidor, nunca no front) |
| `YOUTUBE_API_KEY` | Chave centralizada do YouTube Data API (grátis, 10.000 unidades/dia; módulo "Vídeos que viralizaram") |
| `DEEPGRAM_API_KEY` | Chave centralizada do Deepgram (transcrição de reuniões; crédito grátis de US$ 200, sem cartão e sem expiração) |
| `FAL_KEY` | Chave centralizada do fal.ai (geração de imagem por IA; FLUX schnell ~US$ 0,003 por imagem; e vídeo com áudio, MiniMax H3) |
| `DASHSCOPE_API_KEY` | Chave centralizada do Model Studio (narração com IA, Qwen3-TTS, em português) |
| `UNSPLASH_ACCESS_KEY` | Chave centralizada do Unsplash (fotos gratuitas no gerador de arte) |
| `PIXABAY_API_KEY` | Chave centralizada do Pixabay (fotos e vídeos gratuitos no gerador de arte) |
| `CANVA_CLIENT_ID` | ID do aplicativo do Canva (conexão por usuário, design editável) |
| `CANVA_CLIENT_SECRET` | Segredo do aplicativo do Canva (só no servidor, nunca no front) |
| `OPENAI_API_KEY` | O cérebro do sistema (provedor OpenAI): escrita com IA dos módulos e dos agentes; sem nenhuma chave de IA, valem os modelos guiados |
| `OPENAI_MODEL` | Opcional: modelo padrão da OpenAI (padrão `gpt-4o-mini`) |
| `OPENAI_MODEL_BARATO` | Opcional: modelo econômico da OpenAI para classificação, triagem e etiquetas |
| `OPENAI_MODEL_FORTE` | Opcional: modelo forte da OpenAI para estratégia, roteiros longos e auditorias (padrão `gpt-4o`) |
| `GEMINI_API_KEY` | Chave centralizada do Gemini (segundo provedor do cérebro; contexto longo e leitura de material grande) |
| `GEMINI_MODEL` | Opcional: modelo padrão do Gemini (padrão `gemini-2.0-flash`) |
| `GEMINI_MODEL_BARATO` | Opcional: modelo econômico do Gemini |
| `GEMINI_MODEL_FORTE` | Opcional: modelo forte do Gemini (padrão `gemini-2.5-pro`) |
| `ANTHROPIC_API_KEY` | Chave centralizada do Claude (terceiro provedor do cérebro; estratégia e roteiros longos) |
| `ANTHROPIC_MODEL` | Opcional: modelo padrão do Claude (padrão `claude-3-5-haiku-latest`) |
| `ANTHROPIC_MODEL_BARATO` | Opcional: modelo econômico do Claude |
| `ANTHROPIC_MODEL_FORTE` | Opcional: modelo forte do Claude (padrão `claude-sonnet-4-5`) |
| `RUNWAY_API_KEY` | Chave centralizada do Runway Dev (provedor secundário de vídeo; o principal continua o fal.ai) |
| `CRON_SECRET` | Segredo do agendador (`scan_all`) |
| `NOTIFY_API_URL` | URL de envio de texto ao gestor (aceita o marcador `{instance}`) |
| `NOTIFY_API_KEY` | Chave do endpoint de notificação |
| `NOTIFY_TO` | Número do gestor, quando não houver um salvo na conta |
| `NOTIFY_INSTANCE` | Instância padrão de envio, quando a conta não tiver uma |
| `NOTIFY_DELAY_MINUTES` | Minutos sem resposta antes do alerta de atraso (padrão 30) |
| `ALLOWED_ORIGIN` | Origem liberada no CORS (opcional) |
| `PUBLIC_BASE_URL` | URL pública do site (para montar os webhooks) |

## Banco de dados

Execute `api/elite_webhooks.sql` no SQL Editor do Supabase antes de usar a
API. Sem as tabelas, o `store` falha explicitamente em produção.

Execute também `api/subscriptions.sql` para criar a tabela `elite_subscriptions`
(assinaturas). A migração única (quem já tem conta fica vitalício) está
comentada dentro do arquivo: rode uma só vez, depois que a tabela existir,
e só quando for ligar a trava de acesso.

Execute também `api/google-tokens.sql` para criar a tabela
`elite_google_tokens` (token de renovação do Google por login, usado pela
conexão OAuth das avaliações e da agenda). Sem ela, a conexão do Google não
grava: o botão "Conectar Google" falha ao salvar e o sistema avisa.

Execute também `api/canva-tokens.sql` para criar a tabela
`elite_canva_tokens` (token de acesso e de renovação do Canva por login,
usado pela conexão do Canva no gerador de arte). Sem ela, a conexão do
Canva não grava: o botão "Conectar Canva" falha ao salvar e o sistema avisa.

Execute também `api/uso-ia.sql` para criar a tabela `elite_uso_ia`
(medição de IA por cliente: cada geração grava provedor, modelo, tarefa,
tokens e o custo realizado; é dela que saem a cota do mês e o painel de
custo). Sem ela, a geração continua funcionando e o painel mostra só o
espelho local do aparelho.

Execute também `api/chaves-ia.sql` para criar a tabela `elite_chaves_ia`
(chave própria de IA do cliente, guardada só no servidor e nunca
devolvida ao navegador). Sem ela, o salvamento da chave própria falha e
o sistema avisa; as gerações seguem pela cota do plano.

## Cérebro de IA com vários provedores, cota e custo (parte 3)

O endpoint `/api/llm` trabalha com três provedores (OpenAI, Gemini e
Claude), todos com chaves centralizadas do servidor: o cliente nunca
cola chave para usar o sistema. Cada tarefa escolhe o nível do modelo:
classificação, triagem e etiquetas usam o modelo econômico; estratégia,
roteiros longos, site, oferta, auditoria e pesquisa usam o modelo
forte; o resto usa o padrão. Antes de gerar, a ação `estimar` declara o
custo estimado; depois de gerar, a resposta traz o custo realizado e a
geração é gravada em `elite_uso_ia`.

A cota conta ações de IA no mês por plano (vitalício, mensal, trial),
só pelo nome do plano: nenhum preço aparece dentro do sistema. A ação
`batalha` roda a mesma tarefa em todos os provedores ligados e devolve
resultado, tempo e custo de cada um (cada provedor que responde conta
uma ação); o cliente escolhe o vencedor e ele vira a rota daquela
tarefa nas próximas gerações. Quem prefere pode guardar a própria
chave (ações `chave-salvar`, `chave-status`, `chave-remover`): com a
chave própria, as gerações não consomem a cota centralizada. A chave
fica só no servidor; a tela recebe apenas "configurada: sim ou não" e o
nome do provedor. Sem nenhuma chave centralizada, o endpoint responde
com a mensagem honesta e o front usa o modelo guiado.

## Vídeo com provedores e pesquisa com fontes (parte 3)

O endpoint `/api/video` é a camada de provedores de vídeo: o fal.ai
(MiniMax H3) é o principal e o Runway Dev é o secundário
(`RUNWAY_API_KEY`), atrás da mesma interface (`gerar` e `status`, com
espera curta e consulta posterior sem gerar de novo). O Higgsfield
entra só no modo guiado no front (prompt pronto e passos), porque não
há caminho de chave no servidor confirmado para ele. O front impõe os
portões antes da geração final: roteiro aprovado, fatos conferidos,
prévia aprovada, imagem de partida aprovada e cena a cena.

O endpoint `/api/pesquisa` lê páginas públicas informadas pelo usuário
(`ler-site` devolve a estrutura para a auditoria; `fontes` lê até 3
páginas e devolve trecho, endereço e data da leitura para a pesquisa
citada). Só endereços públicos http/https são aceitos: endereços
internos, locais e de metadados são recusados, cada redirecionamento é
conferido de novo e a leitura tem teto de tamanho e de tempo. Nada é
raspado de buscador: só a página que o usuário informou.

O endpoint `/api/ponte-automacao` é a ponte para os fluxos externos do
próprio cliente (n8n, Make, Zapier): `testar` dispara um evento de
teste para o endereço https declarado e `disparar` envia um evento
declarado (lead novo, venda fechada) com os dados do evento. O front só
dispara com a ponte ligada e o evento declarado pelo cliente, e cada
disparo fica no histórico visível do painel. A mesma trava de endereços
públicos da leitura de sites vale aqui, e a resposta devolve só o
status HTTP do destino. A configuração da ponte (endereço, eventos,
histórico) vive nos dados da conta, isolada por login; nenhum SQL novo
é necessário.

## Conexão do Google por OAuth (avaliações + agenda)

O usuário não cola chave nenhuma: toca em "Conectar Google", entra com a
conta Google que administra o perfil da empresa e autoriza. O e-mail
identifica a conta, mas é o login no Google que autoriza (não dá para
puxar avaliações só com o e-mail digitado). O servidor guarda só o token
de renovação, por e-mail de login, e renova o acesso a cada chamada.
Cada login conecta só a própria conta: as avaliações e a agenda de uma
empresa nunca aparecem no sistema de outra.

Configuração única do servidor (uma vez, grátis):
1. Crie um projeto no Google Cloud (ou use o mesmo da Biblioteca de Anúncios, se houver).
2. Ative as APIs: Google Business Profile API (My Business), Google Calendar API e My Business Notifications API (para o aviso de avaliação nova, depois).
3. Em APIs e Serviços, Credenciais, crie um cliente OAuth (tipo "Aplicativo da Web"), com a URL do sistema (ex.: https://elite-ai-comercial.vercel.app/) como URI de redirecionamento autorizado.
4. Preencha o formulário de acesso da Business Profile API (Application for Basic API Access): precisa de um perfil verificado há mais de 60 dias com site; a aprovação leva semanas e a cota é zero até aprovar. Sem essa aprovação, a leitura e a resposta ao vivo não funcionam, e o modo de colar a avaliação continua valendo.
5. Configure no Vercel: `GOOGLE_OAUTH_CLIENT_ID` e `GOOGLE_OAUTH_CLIENT_SECRET` (o segredo nunca vai para o front).
6. Execute `api/google-tokens.sql` no Supabase.

Fluxo do usuário: Conectar Google, entrar com a conta que administra o
perfil, autorizar, voltar ao sistema, tocar em "Procurar meus perfis" e
escolher o perfil da empresa. Para desconectar, o botão Desconectar apaga
o token guardado; revogar em Conta Google, Segurança, Acesso de terceiros
também invalida.

A agenda usa a mesma conexão (escopo calendar incluído na autorização):
depois de conectar, o botão "Buscar compromissos do Google" traz os
compromissos e "Enviar p/ Google" manda os agendamentos daqui para lá.

## Biblioteca de Anúncios

A busca ao vivo usa a API oficial da Meta (`ads_archive`) com UMA chave
centralizada do servidor, que serve todos os usuários. O usuário nunca vê
campo de chave nem cola nada.
1. Uma única vez, a configuração do servidor cria o aplicativo no Meta for
   Developers (grátis): em developers.facebook.com, crie um aplicativo,
   ative a API da Biblioteca de Anúncios (Ad Library API) e gere o token
   de acesso com a permissão `ads_read`. A Meta precisa aprovar o aplicativo.
2. Configure o token como variável de ambiente `META_AD_LIBRARY_TOKEN`
   no Vercel. O token fica no servidor e nunca aparece para o usuário.
   Nunca embuta o valor do token no código.
3. Sem a chave centralizada, vale o modo
   manual: cole os dados do anúncio e o sistema classifica com a mesma
   regra (cópias ao longo do tempo).
A busca direta em facebook.com/ads/library é bloqueada pelo servidor da
Meta, por isso o caminho é a API oficial.

## Trava de nicho (Biblioteca e Prospecção)

A Biblioteca de Anúncios e a Prospecção Ativa seguem o nicho escolhido
no Perfil (onboarding): por padrão mostram só anúncios e prospectos
daquele nicho, nada misturado. A busca ao vivo sempre inclui o termo do
nicho; os modelos salvos e os prospectos são filtrados pelo nicho do
login (o tipo do nicho, com sub-nichos reconhecidos, e a comparação de
texto). O usuário pode trocar o nicho nas configurações do Perfil: a
biblioteca e a prospecção passam a seguir o nicho novo, e o que era de
outro nicho fica oculto (não apagado). Os dados da biblioteca e da
prospecção ficam guardados por login: cada conta só vê os seus.

## Acesso por assinatura (trava)

- A Cakto avisa cada evento de assinatura no webhook (`/api/cakto-webhook`,
  com o segredo `CAKTO_WEBHOOK_SECRET`): criada/paga renova o período por
  30 dias, cancelada mantém o acesso até o fim do período pago, pagamento
  com falha marca inadimplente.
- Ao entrar, o painel consulta `/api/subscription` com a sessão do usuário.
  Sem registro na tabela, o acesso continua liberado: a trava só bloqueia
  quando existe um registro explícito de cancelamento/expiração com o
  período pago já encerrado. Quem tem plano vitalício entra sempre.
- A tela de bloqueio mostra o link de renovação (checkout da assinatura).
  Nada aqui mexe em logins, contas ou vendas: só a tabela de assinaturas.

## Notificações push (preparação)

O arquivo `sw.js` (raiz do repositório) já existe e o painel já registra o
service worker e pede permissão de notificação no navegador. Isso é só a
preparação: o push de verdade, com o painel fechado, exige um backend que
envie push com VAPID e a permissão do usuário no aparelho. Sem esse backend,
os avisos aparecem com o painel aberto (central "Avisos" no topo) e, com
permissão concedida, como notificação local do navegador. Nada é enviado
sozinho e o push não está prometido como funcionando nesta versão.

Para ligar o push de verdade, falta:
1. Um backend (pode ser hospedado no Oracle Cloud, sempre ligado) com um
   par de chaves VAPID, guardando a inscrição de cada aparelho.
2. O usuário permitir notificações no navegador e instalar o sistema na
   tela inicial (PWA).
3. O backend enviar o push (título, corpo e URL) para a inscrição do
   aparelho quando houver um aviso novo.

O Oracle (banco + servidor gratuito) hospeda esse backend, mas NÃO substitui
as integrações: Facebook e Instagram precisam da API da Meta e de aprovação
da Meta, e o WhatsApp precisa da API oficial do WhatsApp ou da Evolution /
Z-API, com número conectado. Por isso essas integrações entram na seção
"Em breve" do painel, cada uma com o que falta para ligar, sem prometer que
já funcionam.

## Geração de imagem (arte por IA)

A arte do Planejador de Conteúdo é gerada localmente em canvas, sem chave:
fundo e cores do modelo do nicho e rodapé com o nome da empresa do usuário.
A arte por IA de verdade (foto ou ilustração gerada a partir do pedido do
usuário) usa o fal.ai (FLUX schnell), com a chave centralizada `FAL_KEY`:
o usuário descreve a imagem, o servidor gera e devolve a URL, e o usuário
pode usar a imagem como fundo da arte em canvas ou baixar direto. O rodapé
com o nome da empresa do usuário entra quando ele baixa a arte; a marca do
sistema nunca aparece na arte. Sem a chave, vale a arte em canvas e o
sistema avisa o que falta configurar, sem prometer que gera. A chave, quando
houver, vai nas variáveis de ambiente do projeto Vercel, nunca no front.

## Transcrição de reuniões (Deepgram)

A seção "Transcrição de reuniões" recebe um arquivo de áudio (até 4 MB) e
devolve o texto em português (Deepgram Nova-3) com as tarefas sugeridas
(só sugestão, revise antes de usar). A chave é centralizada
(`DEEPGRAM_API_KEY`, crédito grátis de US$ 200, sem cartão e sem expiração):
o usuário não cola nada. Sem a chave, o sistema avisa que a transcrição
ainda está a caminho. A transcrição fica salva por login,
só no navegador, e nada é publicado ou enviado sozinho.

## Fotos e vídeos gratuitos (Unsplash, Pixabay, Openverse)

O gerador de arte busca fotos de fundo gratuitas em três fontes, com
chaves centralizadas no servidor (`UNSPLASH_ACCESS_KEY` e
`PIXABAY_API_KEY`; Openverse não precisa de chave): o usuário digita o
que quer buscar, escolhe a foto e ela vira o fundo da arte em canvas
(ou o editor avisa quando o servidor da foto bloqueia o uso). Cada foto
mostra a fonte e o autor, com o link da fonte. Sem nenhuma chave
configurada, o sistema usa só as fontes que não precisam de chave e avisa
quais fontes estão desligadas. Nenhuma foto é inventada: sem resultado, a
busca volta vazia.

## Canva por OAuth (por usuário)

O usuário conecta a própria conta do Canva ("Conectar Canva") e cria o
design a partir do gerador de arte ("Criar design no Canva"): o sistema
abre o design editável no Canva, com o tamanho certo (feed 1080x1080 ou
stories 1080x1920), e o usuário finaliza a arte lá. O texto pronto do
planejador fica no sistema para copiar. A conexão é por OAuth com PKCE,
escopos de design e asset, e o servidor guarda só o token por e-mail de
login (tabela `elite_canva_tokens`), renovando o acesso quando expira.
Configuração única do servidor (uma vez, grátis):
1. Crie um aplicativo no Canva Developer Portal (grátis).
2. Configure o redirecionamento para a URL do sistema
   (ex.: https://elite-ai-comercial.vercel.app/) e os escopos
   `design:content:read`, `design:content:write`, `asset:read` e
   `asset:write`.
3. Configure no Vercel: `CANVA_CLIENT_ID` e `CANVA_CLIENT_SECRET`
   (o segredo nunca vai para o front).
4. Execute `api/canva-tokens.sql` no Supabase.
Sem as chaves do aplicativo, o sistema avisa que a conexão do Canva
ainda está a caminho. O custo é zero para o dono e
para o usuário.

## O cérebro (OpenAI) e os modelos guiados

Os módulos de modelo guiado (Briefing, Proposta, Coach de objeção,
Legendas) funcionam sem chave, com o selo "Modelo guiado · revise antes
de usar". Com a chave centralizada `OPENAI_API_KEY` configurada no
servidor, o botão "Escrever com IA" (ou "Reescrever com IA" / "Gerar
com IA") chama o LLM e gera de verdade, com o selo "Gerado com IA ·
revise antes de usar": o pedido vai só com os fatos informados pelo
usuário, nunca com dado inventado, e o resultado nunca é publicado ou
enviado sozinho. Sem a chave, o botão devolve o modelo guiado e avisa.
O endpoint `/api/llm` só aceita pedidos de até 2.000 caracteres de
instrução e 6.000 de texto, com limite de 30 segundos por chamada, e
nunca devolve o valor da chave. A chave vai nas variáveis de ambiente
do projeto Vercel, nunca no front.

## O que nunca entra no sistema

- Nenhum wrapper não oficial de CapCut ou de Midjourney: nenhum dos
  dois tem API pública, e o uso por automação não oficial viola os
  termos deles. Edição de vídeo no servidor segue fora; no Mac do
  usuário, o Edits (Apple) e o DaVinci Resolve têm API local.
- Nada de remove.bg: o serviço encerra em 01/12/2026.
- Nenhuma raspagem do Google (nem de avaliações, nem de busca): só as
  APIs oficiais (Business Profile API, Places API e YouTube Data API),
  com chave centralizada ou OAuth, e com o aviso honesto quando a chave
  não está configurada.

## Deploy

1. Conecte este repositório ao projeto Vercel (a página principal é
   `index.html`, na raiz).
2. Configure as variáveis acima no projeto Vercel.
3. Execute `api/elite_webhooks.sql` no Supabase.
4. Configure os webhooks no provedor (Evolution API / Meta) apontando para
   as URLs geradas pela API.

## Som de venda gravado

O som de venda é uma gravação real de caixa registradora, embutida em
base64 no `index.html` (elemento `<audio id="som-venda">`) e tocada
primeiro ao registrar uma venda. Se o áudio gravado falhar, entra a
síntese WebAudio (`tocarCaixa`) como reserva. O liga/desliga em
Perfil/Configurações continua valendo.

Fonte da gravação: National Cash Register modelo 642 (1912), gravada no
museu Wolkoff, Lappeenranta, por Work With Sounds / Werstas, licença
CC BY, via Wikimedia Commons (trecho de 8,4 a 11,4 s do arquivo
original de 16 s):
https://commons.wikimedia.org/wiki/File:WWS_CashregisteratWolkoffHouseMuseum.ogg
O arquivo binário não vai ao repositório porque o push por snapshot só
aceita texto; a gravação está embutida em base64 no `index.html`.

A gravação é pré-carregada ao abrir o painel e no primeiro toque ou
tecla (`precarregarSom`, chamada por um `useEffect` no `App`), para
não engasgar na primeira venda: sem o pré-carregamento, o navegador
só busca o áudio na primeira interação e o primeiro toque pode sair
cortado.

## Arte inteligente, legendas, hashtags, calendário e banco de frases

Tudo local, sem chave e sem enviar nada: sugestões de arte por ocasião
(`OCASIOES_ARTE`), modelos de legenda por objetivo (`LEGENDAS_MODELO`),
hashtags por nicho (`HASHTAGS_NICHO`), datas comemorativas
(`DATAS_COMEMORATIVAS`) e frases prontas por nicho (`FRASES_NICHO`),
tudo travado pelo nicho do cadastro e com a marca da empresa do usuário.
O cliente escolhe uma sugestão, revisa e edita antes de publicar: nada
é postado automaticamente. No editor de arte, a cor de fundo é livre
(sólida ou degradê) e a cor do texto pode ser aplicada a todas as
camadas de uma vez.

## Editor de arte (Planejador de Conteúdo)

O editor é todo local, sem API paga e sem enviar nada: o usuário sobe
uma foto de fundo (fica só no navegador), adiciona textos, arrasta cada
texto na prévia, muda fonte, tamanho, cor e negrito, e baixa o PNG em
feed (1080x1080) ou stories (1080x1920). A marca da arte continua sendo
o nome da empresa do cadastro, e os modelos seguem travados pelo nicho
escolhido no perfil. A arte por IA de verdade usa o fal.ai (veja a seção
acima), as fotos de fundo gratuitas usam Unsplash, Pixabay e Openverse,
e o Canva abre o design editável; quando a chave de cada serviço não
está configurada, o sistema avisa o que falta configurar, sem prometer
que já funciona.

## Novidades por e-mail

No sino de Novidades do painel há a opção "Receber novidades por
e-mail", que grava só a preferência localmente (localStorage
`elite_novi_email`) e usa o e-mail do cadastro. O modelo do e-mail já
está pronto no código (`modeloEmailNovidades` no `index.html`: assunto,
texto e HTML com as 5 novidades mais recentes).

O envio de verdade ainda NÃO existe: precisa de um backend com o
serviço de e-mail configurado. No Oracle Cloud Always Free, o serviço
é o Oracle Email Delivery (SMTP), gratuito no nível gratuito. Falta:
1. Criar o Oracle Email Delivery e um usuário SMTP com as credenciais.
2. Configurar no backend as variáveis `OCI_SMTP_HOST`,
   `OCI_SMTP_USER`, `OCI_SMTP_PASS` e `EMAIL_FROM`.
3. O backend ler a preferência de cada conta e enviar o modelo
   (`modeloEmailNovidades`) quando uma novidade nova for publicada.
Sem isso, o aviso dentro do sistema (sino) continua sendo o canal que
funciona. Nenhum e-mail é enviado por esta versão.

## Aviso de avaliação nova (Google Business Notifications API)

O Google avisa quando chega avaliação nova por Pub/Sub, em vez de o
sistema ficar perguntando de tempos em tempos. Passos, no mesmo projeto
do Google Cloud da conexão de avaliações (depois que o acesso da API do
Business Profile for aprovado):
1. Ative a API My Business Notifications e crie um tópico no Pub/Sub
   (ex.: `elite360-reviews`).
2. Dê permissão de publicação no tópico para
   `mybusiness-api-pubsub@system.gserviceaccount.com`.
3. Ligue o tópico à conta com a Notifications API (recurso
   `accounts/{accountId}/notifications`, tipos `NEW_REVIEW` e
   `UPDATED_REVIEW`).
4. Um endpoint no servidor recebe a mensagem do Pub/Sub, busca a
   avaliação nova pela API de avaliações e grava como pendente na conta
   dona (sempre filtrada pelo e-mail da sessão, nunca global).
Enquanto o aviso por Pub/Sub não estiver ligado, o botão "Buscar
avaliações do Google" dentro do sistema faz a checagem manual (polling):
é só tocar nele para conferir as novas.

## Diagnóstico do servidor (`lib/server/handlers/health.ts`)

- `GET /api/health` — sem autenticação: responde SÓ com booleans (o que está
  configurado no servidor: `supabase`, `metaToken`, `youtube`, `metaAds`,
  `googleOAuth`, `llm`, `transcricao`, `fal`, `stock`, `canva`, `voz`). Nenhum valor de chave, token ou segredo aparece na
  resposta, nem parcial. O front consulta antes da busca ao vivo (e das
  outras funções da nuvem) para mostrar a mensagem certa quando algo falha:
  servidor sem configuração, conta sem confirmar, ou chave que falta.

## Módulos de vendas (Closer) e conteúdo (Outliers, Finder, ads)

- `lib/server/handlers/outliers.ts` — vídeos que viralizaram no YouTube: busca os vídeos
  recentes do assunto (só em inglês, nos EUA), com views e a mediana do
  canal. Chave centralizada `YOUTUBE_API_KEY` (grátis, Google Cloud).
- `lib/server/handlers/transcribe.ts` — transcrição de reuniões (Deepgram Nova-3, pt-BR):
  recebe áudio em base64 (até 4 MB) e devolve o texto. Chave centralizada
  `DEEPGRAM_API_KEY` (crédito grátis de US$ 200, sem cartão e sem expiração).
- `lib/server/handlers/fal.ts` — geração de imagem por IA (fal.ai, FLUX schnell): recebe o
  pedido do usuário e devolve a URL da imagem gerada. Chave centralizada
  `FAL_KEY`. A arte gerada leva o nome da empresa do cliente no rodapé,
  nunca a marca do sistema. E vídeo com áudio (MiniMax H3): recebe o pedido
  (e a imagem de início, quando houver) e devolve o clipe com áudio nativo;
  como o vídeo demora, o pedido fica na fila e o front consulta o andamento
  com `video-status`, sem gerar de novo.
- `lib/server/handlers/voz.ts` — narração com IA (Qwen3-TTS, Model Studio):
  recebe o texto (no máximo 600 caracteres) e a voz e devolve o link do
  áudio em português, válido por 24 horas. Chave centralizada
  `DASHSCOPE_API_KEY`. Vozes do sistema: Cherry, Serena, Ethan, Kai, Maia
  e Ryan; a voz clonada é o id criado na configuração do servidor no console do
  Model Studio, a partir de um áudio curto de referência.
- `lib/server/handlers/tribunal.ts` — Tribunal de IAs: recebe a ideia ou
  oferta e devolve o veredito (construir, corrigir ou desistir) de quatro
  vozes (o que acredita, o cético, o investidor e o juiz) com 3 próximos
  passos. Usa o cérebro (`OPENAI_API_KEY`); sem a chave, responde com
  `guiado: true` e o front usa o modelo guiado.
- `lib/server/handlers/stock.ts` — busca de fotos e vídeos gratuitos (Unsplash, Pixabay,
  Openverse): chaves centralizadas `UNSPLASH_ACCESS_KEY` e
  `PIXABAY_API_KEY`; Openverse não precisa de chave. Devolve foto, autor,
  fonte e link da fonte. E busca de sons (efeitos sonoros) na Openverse,
  também sem chave: devolve o link do som, autor, licença e duração.
- `lib/server/handlers/llm.ts` — camada de execução do cérebro (OpenAI): com a chave
  centralizada `OPENAI_API_KEY`, os módulos de modelo guiado (brief,
  proposta, coach, legendas) geram de verdade; sem a chave, o front usa
  os modelos guiados com o selo "Modelo guiado".
- `lib/server/handlers/canva-oauth.ts` — conexão do Canva por OAuth por usuário (gera a
  URL de autorização com PKCE, troca o código pelo token, informa se a
  conta segue conectada, desconecta) e criação de design editável a
  partir do gerador de arte. Chaves do aplicativo configurado no servidor:
  `CANVA_CLIENT_ID` e `CANVA_CLIENT_SECRET`. Tokens por login.
- `api/canva-tokens.sql` — tabela `elite_canva_tokens` (token de acesso e
  de renovação do Canva por login). Rodar uma vez no Supabase.
- `lib/server/llm.ts` — camada de execução do cérebro (OpenAI):
  disponibilidade, validação do pedido, montagem do corpo e extração do
  texto da resposta, com modelo padrão e limite de tempo.
- `lib/server/handlers/finder.ts` — verifica se o link do post original da Busca por dor
  existe e está no ar (só URL pública). A busca em si roda no navegador.
- `lib/server/handlers/ads-account.ts` — conexão da conta de anúncios por OAuth (Meta Ads,
  escopo `ads_read`: só leitura) e leitura dos anúncios dos últimos 30 dias.
  Aplicativo da Meta `META_ADS_APP_ID` / `META_ADS_APP_SECRET` (grátis).
- `api/meta-ads-tokens.sql` — tabela `elite_meta_ads_tokens` (token de acesso
  de longa duração por login + conta de anúncios). Rodar uma vez no Supabase.
- `lib/server/handlers/pesquisa.ts` — leitura de site e de fontes com
  trava de endereços internos, e consulta pública de empresa por CNPJ e
  de endereço por CEP (BrasilAPI, dado público, sem chave): devolve
  nome, cidade, atividade e situação com a fonte e a data da consulta.
- `lib/server/handlers/health.ts` — diagnóstico só com booleans do que
  está configurado no servidor (inclui `whatsapp`: WA_API_URL/WA_API_KEY).
- `lib/server/handlers/voz-estudio.ts` — voz do Estúdio de Voz e Vídeo:
  estilos de voz (natural, locutor, animado, calmo, comercial, narrador),
  custo declarado antes de gerar e escada de provedores (ElevenLabs
  `ELEVENLABS_API_KEY`, OpenAI, Gemini, Qwen3-TTS). Sem chave, o front
  fala com a voz do navegador no mesmo estilo. Uso conta na cota de IA.
- `lib/server/tts.ts` — catálogo de estilos, escada de provedores, custo
  estimado e montagem das chamadas de TTS (funções puras testáveis).
- `lib/server/handlers/midia-projetos.ts` — projetos do Estúdio (receita:
  legenda, cortes, trilha, formato, transcrição com tempos), isolados por
  login. O arquivo de vídeo fica no aparelho do cliente.
- `api/midia-projetos.sql` — tabela `elite_midia_projetos` (projetos do
  Estúdio por login, RLS ligado). Rodar uma vez no Supabase.
