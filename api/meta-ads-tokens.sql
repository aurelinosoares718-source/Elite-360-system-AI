-- Tabela de tokens da conta de anúncios (Meta Ads, PR 8).
-- Um token de acesso de longa duração por login, junto com a conta de
-- anúncios conectada. O token só é usado pelo servidor para ler os anúncios
-- dos últimos 30 dias (escopo ads_read: só leitura, nunca altera nada).
-- Rodar uma vez no Supabase (SQL Editor). Sem RLS por enquanto: o acesso é
-- sempre filtrado por e-mail no código do servidor.
create table if not exists public.elite_meta_ads_tokens (
  email text primary key,
  access_token text not null,
  ad_account_id text not null,
  ad_account_name text,
  updated_at timestamptz not null default now()
);
