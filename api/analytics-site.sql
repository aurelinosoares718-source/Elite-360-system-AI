-- Elite 360: analítica do site do cliente (visitas, cliques e etapas do funil), isolada por e-mail.
-- Aditivo e retrocompatível: não altera nenhuma tabela existente. Execute uma vez no SQL Editor do Supabase.
-- RLS ativado sem políticas: somente a chave de serviço (servidor) acessa. O navegador nunca lê esta tabela diretamente;
-- o contador do site envia pelo endpoint /api/analytics-site com o token do servidor, e o resumo volta pelo mesmo
-- endpoint com a sessão do usuário.
-- Sem esta tabela, a importação manual de eventos continua funcionando no navegador.

create table if not exists elite_analytics_site (
  id bigint generated always as identity primary key,
  email text not null,
  tipo text not null default 'visita', -- 'visita', 'clique', 'conversao' ou 'etapa'
  pagina text not null default '/',
  botao text,
  etapa text,
  data date not null,
  created_at timestamptz default now()
);
create index if not exists elite_analytics_site_email on elite_analytics_site (email, created_at desc);

alter table elite_analytics_site enable row level security;
