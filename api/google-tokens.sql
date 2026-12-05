-- Elite 360: tokens de renovação do Google (OAuth), isolados por e-mail de login.
-- Aditivo e retrocompatível: não altera nenhuma tabela existente. Execute uma vez no SQL Editor do Supabase.
-- RLS ativado sem políticas: somente a chave de serviço (servidor) acessa. O navegador nunca lê esta tabela diretamente;
-- a conexão passa pelo endpoint /api/google-oauth, com a sessão do usuário.
-- O que fica guardado aqui é SÓ o token de renovação (refresh token), um por login.
-- O token de acesso (1 hora) nunca é guardado: cada chamada troca o de renovação por um novo.
-- Ao desconectar, a linha é apagada. Revogar no Google (Conta Google, Segurança, Acesso de terceiros)
-- também invalida o token guardado aqui.

create table if not exists elite_google_tokens (
  email text primary key,
  refresh_token text not null,
  escopos text,
  updated_at timestamptz default now()
);

alter table elite_google_tokens enable row level security;
