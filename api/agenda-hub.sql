-- Elite 360: hub de agendas (compromissos importados e reservas do agendador externo), isolado por e-mail.
-- Aditivo e retrocompatível: não altera nenhuma tabela existente. Execute uma vez no SQL Editor do Supabase.
-- RLS ativado sem políticas: somente a chave de serviço (servidor) acessa. O navegador nunca lê esta tabela diretamente;
-- o hub passa pelo endpoint /api/agenda-hub, com a sessão do usuário (ou o token do servidor no webhook do agendador).
-- Sem esta tabela, a importação .ics continua funcionando no navegador e os compromissos ficam só no aparelho.

create table if not exists elite_agenda_hub (
  id bigint generated always as identity primary key,
  email text not null,
  titulo text not null default '',
  data date not null,
  hora text, -- 'HH:MM' quando houver
  origem text not null default 'Agenda importada',
  ext_id text, -- id do evento na agenda de origem (dedupe)
  created_at timestamptz default now(),
  unique (email, ext_id)
);
create index if not exists elite_agenda_hub_email_data on elite_agenda_hub (email, data);

alter table elite_agenda_hub enable row level security;
