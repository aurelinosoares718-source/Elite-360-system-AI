-- Elite 360: chave própria de IA do cliente (opcional), guardada só no servidor.
-- Aditivo e retrocompatível: não altera nenhuma tabela existente. Execute uma vez no SQL Editor do Supabase.
-- RLS ativado sem políticas: somente a chave de serviço (servidor) acessa. A chave nunca é devolvida ao navegador:
-- o painel só recebe "configurada: sim ou não" e o nome do provedor.
-- Quem usa a própria chave não consome a cota centralizada do plano.

create table if not exists elite_chaves_ia (
  email text primary key,
  provedor text not null, -- 'openai', 'gemini' ou 'claude'
  chave text not null,
  updated_at timestamptz default now()
);

alter table elite_chaves_ia enable row level security;
