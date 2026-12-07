-- Elite 360: leads dos formulários do Facebook e do Instagram, isolados por e-mail da conta dona.
-- Aditivo e retrocompatível: não altera nenhuma tabela existente. Execute uma vez no SQL Editor do Supabase.
-- RLS ativado sem políticas: somente a chave de serviço (servidor) acessa. O navegador nunca lê esta tabela diretamente;
-- os leads chegam pelo webhook /api/leads-meta (assinatura da Meta validada no servidor) e a lista passa pelo mesmo
-- endpoint com a sessão do usuário.
-- Sem esta tabela, a importação do CSV do formulário continua funcionando no navegador.

create table if not exists elite_leads_meta (
  id bigint generated always as identity primary key,
  email text not null, -- conta dona do sistema
  nome text not null default '',
  tel text,
  contato_email text,
  origem text not null default 'Formulário Meta',
  leadgen_id text, -- id do lead na Meta (dedupe)
  created_at timestamptz default now(),
  unique (email, leadgen_id)
);
create index if not exists elite_leads_meta_email on elite_leads_meta (email, created_at desc);

alter table elite_leads_meta enable row level security;
