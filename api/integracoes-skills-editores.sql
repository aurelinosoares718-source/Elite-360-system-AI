-- PR 27: Central de Integrações Inteligente, Skills autoativas e Editores Pro.
-- Aditivo, com RLS ligado. Tokens de provedor moram só no servidor
-- (token_ref guarda a referência do token da conta; nunca volta ao cliente).
create table if not exists public.elite_integracoes_conta (
  email text not null,
  integracao text not null,
  estado text not null default 'nao-ligado',
  escopos jsonb not null default '[]'::jsonb,
  token_ref text,
  expira_em timestamptz,
  ligado_em timestamptz,
  ultimo_teste_em timestamptz,
  ultimo_teste_ok boolean not null default false,
  detalhe text,
  updated_at timestamptz not null default now(),
  primary key (email, integracao)
);
alter table public.elite_integracoes_conta enable row level security;

create table if not exists public.elite_skills_ativas (
  email text not null,
  skill text not null,
  nivel text not null default 'leitura' check (nivel in ('leitura', 'escrita')),
  ativada_em timestamptz not null default now(),
  recibo text,
  updated_at timestamptz not null default now(),
  primary key (email, skill)
);
alter table public.elite_skills_ativas enable row level security;

create table if not exists public.elite_midia_pro_jobs (
  id bigint generated always as identity primary key,
  email text not null,
  tipo text not null check (tipo in ('foto', 'video')),
  acao text not null,
  estado text not null default 'preparado' check (estado in ('preparado', 'concluido', 'erro')),
  detalhe text,
  created_at timestamptz not null default now()
);
create index if not exists elite_midia_pro_jobs_email_idx on public.elite_midia_pro_jobs (email, created_at desc);
alter table public.elite_midia_pro_jobs enable row level security;
