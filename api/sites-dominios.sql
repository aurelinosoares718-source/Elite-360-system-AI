-- Elite 360 System AI — Site Builder Pro: sites e domínios por conta (PR 27).
-- Script aditivo: só cria a tabela nova. Não altera nem apaga nada existente.
-- Rode no SQL Editor do Supabase do projeto Elite 360 quando o acesso voltar.

create table if not exists public.elite_sites_dominios (
  id bigint generated always as identity primary key,
  email text not null,
  dominio text not null default '',
  status text not null default 'rascunho',
  registrador text not null default '',
  preco numeric,
  moeda text not null default '',
  expira_em date,
  projeto_vercel text not null default '',
  url_publicada text not null default '',
  referencia_url text not null default '',
  estilo_id text not null default '',
  nota_anti_amador numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (email, dominio)
);

create index if not exists elite_sites_dominios_email_idx
  on public.elite_sites_dominios (email, updated_at desc);

alter table public.elite_sites_dominios enable row level security;

-- Sem políticas públicas: o acesso é só pelo servidor (chave de serviço),
-- sempre filtrado pelo e-mail da conta dona do registro.
