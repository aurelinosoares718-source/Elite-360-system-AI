-- Elite 360 System AI: numeros do Google e recibos da melhoria continua.
-- Script aditivo: cria duas tabelas novas, sem tocar em dados existentes.
-- Rodar uma unica vez no SQL Editor do Supabase do projeto Elite 360.
-- Seguranca: RLS ligado e nenhuma policy publica; o servidor acessa com a
-- chave de servico e filtra sempre pelo e-mail do login.

create table if not exists public.elite_google_metricas (
  email text not null,
  mes text not null,
  origem text not null default 'manual' check (origem in ('api', 'manual')),
  metricas jsonb not null default '{}'::jsonb,
  palavras jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (email, mes)
);

alter table public.elite_google_metricas enable row level security;

create table if not exists public.elite_melhoria_auditorias (
  id bigint generated always as identity primary key,
  email text not null,
  data date not null,
  verificou jsonb not null default '[]'::jsonb,
  achados jsonb not null default '[]'::jsonb,
  propostas integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.elite_melhoria_auditorias enable row level security;

create index if not exists elite_melhoria_auditorias_email_idx
  on public.elite_melhoria_auditorias (email, created_at desc);
