-- Elite 360 System AI: projetos do Construtor de UGC.
-- Script aditivo: cria uma tabela nova, sem tocar em dados existentes.
-- Rodar uma unica vez no SQL Editor do Supabase do projeto Elite 360.
-- Guarda o recibo de cada UGC: prompt, persona, gancho falado, evidencia
-- do nicho, nota do portao de autenticidade, rota de geracao e o link do
-- video gerado. Nada aqui publica sozinho: o video volta para o dono
-- conferir e aprovar.
-- Seguranca: RLS ligado e nenhuma policy publica; o servidor acessa com a
-- chave de servico e filtra sempre pelo e-mail do login.

create table if not exists public.elite_ugc_projetos (
  id text not null,
  email text not null,
  titulo text not null default 'UGC sem titulo',
  persona_id text not null default '',
  estilo text not null default 'indicacao' check (estilo in ('indicacao', 'reacao', 'mostrando')),
  canal text not null default 'reels-organico' check (canal in ('reels-organico', 'anuncio', 'tiktok', 'shorts')),
  frase text not null default '',
  prompt text not null default '',
  roteiro text not null default '',
  evidencia text not null default '',
  nota_portao numeric not null default 0,
  rota text not null default '',
  estado text not null default 'rascunho' check (estado in ('rascunho', 'gerando', 'pronto', 'guiado', 'aprovado')),
  video_url text not null default '',
  consulta text not null default '',
  updated_at timestamptz not null default now(),
  primary key (email, id)
);

alter table public.elite_ugc_projetos enable row level security;

create index if not exists elite_ugc_projetos_email_idx
  on public.elite_ugc_projetos (email, updated_at desc);
