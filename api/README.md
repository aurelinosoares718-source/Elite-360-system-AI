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
- `api/elite_webhooks.sql` — tabelas do Supabase usadas pela API.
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

## Notificações push (preparação)

O arquivo `sw.js` (raiz do repositório) já existe e o painel já registra o
service worker e pede permissão de notificação no navegador. Isso é só a
preparação: o push de verdade, com o painel fechado, exige um backend que
envie push com VAPID e a permissão do usuário no aparelho. Sem esse backend,
os avisos aparecem com o painel aberto (central "Avisos" no topo) e, com
permissão concedida, como notificação local do navegador. Nada é enviado
sozinho e o push não está prometido como funcionando nesta versão.

## Deploy

1. Conecte este repositório ao projeto Vercel (a página principal é
   `index.html`, na raiz).
2. Configure as variáveis acima no projeto Vercel.
3. Execute `api/elite_webhooks.sql` no Supabase.
4. Configure os webhooks no provedor (Evolution API / Meta) apontando para
   as URLs geradas pela API.
