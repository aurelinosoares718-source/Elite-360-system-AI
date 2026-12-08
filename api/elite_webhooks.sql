-- Elite 360: tabelas NOVAS para eventos de webhook, isoladas por dono (owner = e-mail do login).
-- Aditivo e retrocompatível: não altera nenhuma tabela existente. Execute uma vez no SQL Editor do Supabase.
-- RLS ativado sem políticas: somente a chave de serviço (servidor) acessa. O navegador nunca lê estas tabelas.
-- 6200: owner é text (e-mail da conta), como o servidor sempre gravou. Bancos criados
-- com a versão antiga (owner uuid) são corrigidos pelo bloco de migração no fim deste arquivo.

create table if not exists elite_wh_events (
  seq bigint generated always as identity primary key,
  owner text not null,
  canal text not null,
  tipo text not null default 'message',
  direcao text not null default 'in',
  nome text, contato text, texto text,
  ts timestamptz not null default now(),
  ext_id text,
  temperatura text,
  unique (owner, ext_id)
);
create index if not exists elite_wh_events_owner_seq on elite_wh_events (owner, seq);
create index if not exists elite_wh_events_owner_contato on elite_wh_events (owner, canal, contato, ts desc);

create table if not exists elite_wh_instances (
  owner text primary key,
  instance text not null,
  status text not null default 'desconectado',
  qr text,
  updated_at timestamptz default now()
);
create table if not exists elite_wh_settings (
  owner text primary key,
  manager_phone text,
  updated_at timestamptz default now()
);
create table if not exists elite_wh_ig_accounts (
  ig_id text primary key,
  owner text not null
);
create table if not exists elite_wh_alerts (
  owner text not null,
  chave text not null,
  created_at timestamptz default now(),
  primary key (owner, chave)
);

alter table elite_wh_events enable row level security;
alter table elite_wh_instances enable row level security;
alter table elite_wh_settings enable row level security;
alter table elite_wh_ig_accounts enable row level security;
alter table elite_wh_alerts enable row level security;

-- Migração para bancos criados com owner uuid (versão antiga deste arquivo):
-- troca o tipo para text sem perder linhas. Em banco novo, não faz nada.
do $$
declare t text;
begin
  foreach t in array array['elite_wh_events','elite_wh_instances','elite_wh_settings','elite_wh_ig_accounts','elite_wh_alerts'] loop
    if exists (
      select 1 from information_schema.columns
      where table_name = t and column_name = 'owner' and data_type = 'uuid'
    ) then
      execute format('alter table %I alter column owner type text using owner::text', t);
    end if;
  end loop;
end $$;
