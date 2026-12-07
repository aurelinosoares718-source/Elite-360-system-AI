-- Elite 360 System AI: projetos do Estudio de Voz e Video.
-- Script aditivo: cria uma tabela nova, sem tocar em dados existentes.
-- Rodar uma unica vez no SQL Editor do Supabase do projeto Elite 360.
-- Guarda so a receita do projeto (legenda, cortes, trilha, formato e a
-- transcricao com tempos). O arquivo de video fica no aparelho do cliente.
-- Seguranca: RLS ligado e nenhuma policy publica; o servidor acessa com a
-- chave de servico e filtra sempre pelo e-mail do login.

create table if not exists public.elite_midia_projetos (
  id text not null,
  email text not null,
  titulo text not null default 'Video sem titulo',
  duracao_seg numeric not null default 0,
  formato text not null default '9:16' check (formato in ('9:16', '1:1', '4:5', '16:9')),
  estilo_legenda text not null default 'classica' check (estilo_legenda in ('classica', 'grande', 'palavra', 'caixa')),
  cortes jsonb not null default '[]'::jsonb,
  musica jsonb not null default '{}'::jsonb,
  transcricao text not null default '',
  palavras jsonb not null default '[]'::jsonb,
  capa_seg numeric not null default 0,
  updated_at timestamptz not null default now(),
  primary key (email, id)
);

alter table public.elite_midia_projetos enable row level security;

create index if not exists elite_midia_projetos_email_idx
  on public.elite_midia_projetos (email, updated_at desc);
