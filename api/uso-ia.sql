-- Elite 360: uso de IA por cliente (medição, cota e custo), isolado por e-mail.
-- Aditivo e retrocompatível: não altera nenhuma tabela existente. Execute uma vez no SQL Editor do Supabase.
-- RLS ativado sem políticas: somente a chave de serviço (servidor) acessa. O navegador nunca lê esta tabela diretamente;
-- o painel de custo passa pelo endpoint /api/llm, com a sessão do usuário.
-- Cada geração de IA grava uma linha: provedor, modelo, tarefa, tokens e o custo realizado do provedor.
-- Sem esta tabela, a geração continua funcionando e o painel de custo mostra só o espelho local.

create table if not exists elite_uso_ia (
  id bigint generated always as identity primary key,
  email text not null,
  mes text not null, -- 'AAAA-MM' do uso
  provedor text not null, -- 'openai', 'gemini' ou 'claude'
  modelo text not null default '',
  tarefa text not null default 'escrita',
  tokens_entrada integer not null default 0,
  tokens_saida integer not null default 0,
  custo_usd numeric(12,6) not null default 0, -- custo realizado do provedor nesta geração
  chave_propria boolean not null default false, -- true quando o cliente usou a própria chave (não conta para a cota)
  created_at timestamptz default now()
);
create index if not exists elite_uso_ia_email_mes on elite_uso_ia (email, mes, created_at desc);

alter table elite_uso_ia enable row level security;
