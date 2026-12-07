-- Elite 360: avisos no celular (push), SMS, caixa de leads da Meta e local do Google.
-- Aditivo e retrocompatível: não altera nenhuma tabela existente, exceto adicionar
-- a coluna email (opcional) em elite_wh_settings para ligar o dono ao e-mail de login.
-- Execute uma vez no SQL Editor do Supabase.
-- RLS ativado sem políticas: somente a chave de serviço (servidor) acessa.
-- O navegador nunca lê estas tabelas diretamente; tudo passa pelos endpoints
-- /api/push, /api/leads e /api/meta-leads, com a sessão do usuário.
-- Sem estas tabelas, o sistema segue funcionando: os avisos ficam no modo guiado
-- (registrados no painel) e a caixa de leads mostra o benefício em breve.

create table if not exists elite_push_inscricoes (
  id bigint generated always as identity primary key,
  owner text not null,
  email text not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  aparelho text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists elite_push_inscricoes_email on elite_push_inscricoes (email);
create index if not exists elite_push_inscricoes_owner on elite_push_inscricoes (owner);

create table if not exists elite_avisos_prefs (
  email text primary key,
  push boolean not null default true,
  sms boolean not null default false,
  tipos jsonb not null default '{}'::jsonb,
  silencio_ini text not null default '22:00',
  silencio_fim text not null default '07:00',
  resumo_hora text not null default '08:00',
  sms_telefone text not null default '',
  sms_cap_mes integer not null default 50,
  updated_at timestamptz default now()
);

create table if not exists elite_sms_log (
  id bigint generated always as identity primary key,
  email text not null,
  mes text not null, -- 'AAAA-MM' do envio
  tipo text not null default 'aviso',
  destino text not null default '',
  texto text not null default '',
  custo_usd numeric(12,6) not null default 0, -- custo declarado do provedor
  enviado boolean not null default false, -- false = modo guiado (seria enviado)
  created_at timestamptz default now()
);
create index if not exists elite_sms_log_email_mes on elite_sms_log (email, mes, created_at desc);

create table if not exists elite_meta_paginas (
  page_id text primary key,
  owner text not null,
  email text not null,
  nome text,
  access_token text, -- token da página, só no servidor, nunca devolvido ao navegador
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists elite_meta_paginas_email on elite_meta_paginas (email);

create table if not exists elite_google_locais (
  email text primary key,
  account_id text not null,
  location_id text not null,
  titulo text,
  updated_at timestamptz default now()
);

alter table elite_wh_settings add column if not exists email text;

alter table elite_push_inscricoes enable row level security;
alter table elite_avisos_prefs enable row level security;
alter table elite_sms_log enable row level security;
alter table elite_meta_paginas enable row level security;
alter table elite_google_locais enable row level security;
