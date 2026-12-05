-- Elite 360 System AI — tokens do Canva por login (OAuth por usuário).
-- Rode uma vez no SQL Editor do Supabase.
-- Cada login conecta só a própria conta Canva: os tokens de uma empresa
-- nunca aparecem no sistema de outra. O token de acesso expira em horas e
-- o de renovação renova sozinho; desconectar apaga a linha.

create table if not exists public.elite_canva_tokens (
  email text primary key,
  access_token text not null,
  refresh_token text not null default '',
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.elite_canva_tokens enable row level security;
