# Elite 360 System AI — API (`api/` + `lib/`)

Funções serverless (Vercel) do Elite 360: webhooks de WhatsApp e Instagram,
motor de governança de leads, alertas ao gestor e ações autenticadas
(status/conexão do WhatsApp, eventos e notificações).

## Layout

- `api/whatsapp.ts` — webhook do WhatsApp (Evolution API / Z-API).
- `api/instagram.ts` — webhook do Instagram (Meta): verificação + directs e comentários.
- `api/[action].ts` — ações autenticadas do WhatsApp (`status`, `connect`, `disconnect`, `events`).
- `api/notify.ts` — alertas ao gestor (`set_manager`, `test`, `scan`) e varredura
  agendada (`scan_all`, com `CRON_SECRET`).
- `api/subscription.ts` — consulta a assinatura da própria conta (sessão JWT):
  responde se o acesso está liberado ou bloqueado. Sem registro, a resposta é
  "liberado" — ninguém perde acesso por falta de registro.
- `api/cakto-webhook.ts` — recebe eventos de assinatura da Cakto e atualiza a
  tabela `elite_subscriptions`. Verificação por segredo compartilhado
  (`CAKTO_WEBHOOK_SECRET`, no cabeçalho `x-cakto-secret` ou na query `?secret=`).
- `api/ad-library.ts` — busca na Biblioteca de Anúncios (Meta Ad Library API)
  pela sessão do usuário, com o token da conta Meta dele (guardado só no
  navegador dele). Sem token, a busca ao vivo não funciona.
- `api/elite_webhooks.sql` — tabelas do Supabase usadas pela API.
- `api/subscriptions.sql` — tabela `elite_subscriptions` (assinaturas) e a
  migração única comentada (quem já tem conta fica vitalício).
- `lib/server/` — módulos compartilhados (`http`, `auth`, `store`, `wa`, `notify`).
- `lib/governance-engine.ts` — motor de governança de leads (regras locais;
  refinamento por LLM é opcional).

As rotas de `api/` importam de `../lib/...`. Não existe mais import de
`../../lib/...`: a pasta `lib/` fica na raiz do repositório.

## Variáveis de ambiente (sem valores — configure no projeto Vercel)

| Variável | Para quê |
| --- | --- |
| `SUPABASE_URL` | URL do projeto Supabase |
| `SUPABASE_KEY` | Chave de serviço do Supabase (só no servidor, nunca no front) |
| `SUPABASE_ANON_KEY` | Chave anônima (validação de sessão) |
| `WEBHOOK_SECRET` | Segredo HMAC dos webhooks (mínimo 16 caracteres) |
| `CAKTO_WEBHOOK_SECRET` | Segredo do webhook de assinatura da Cakto (configure o mesmo valor na URL do webhook dentro da Cakto) |
| `META_APP_SECRET` | Segredo do app Meta (assinatura do webhook do Instagram) |
| `IG_VERIFY_TOKEN` | Token de verificação do webhook do Instagram |
| `WA_API_URL` | URL base da Evolution API (WhatsApp) |
| `WA_API_KEY` | Chave da Evolution API |
| `OPENAI_API_KEY` | Opcional: refina a classificação de leads (sem ela, valem as regras locais) |
| `OPENAI_MODEL` | Opcional: modelo da OpenAI |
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

## Biblioteca de Anúncios

A busca ao vivo usa a API oficial da Meta (`ads_archive`) e precisa do
token da conta Meta do usuário, com a permissão `ads_read` (gratuita):
1. Em developers.facebook.com, crie um aplicativo e ative a API da
   Biblioteca de Anúncios (Ad Library API).
2. Gere o token de acesso com a permissão `ads_read` e cole no campo
   dentro da seção Biblioteca de Anúncios. O token fica só no navegador.
3. Sem o token, vale o modo manual: cole os dados do anúncio e o sistema
   classifica com a mesma regra (cópias ao longo do tempo).
A busca direta em facebook.com/ads/library é bloqueada pelo servidor da
Meta, por isso o caminho é a API oficial.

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
usuário) exige uma chave de API de geração de imagem (ex.: OpenAI Images),
ainda não configurada. Sem a chave, vale a arte em canvas. A chave, quando
houver, vai nas variáveis de ambiente do projeto Vercel, nunca no front.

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
escolhido no perfil. A arte por IA de verdade (foto gerada a partir do
pedido) continua exigindo a chave de API de geração de imagem, ainda
não configurada (veja a seção acima).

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
