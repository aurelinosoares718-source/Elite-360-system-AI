-- Elite 360: tabela de assinaturas (pagamento), isolada por e-mail.
-- Aditivo e retrocompatível: não altera nenhuma tabela existente. Execute uma vez no SQL Editor do Supabase.
-- RLS ativado sem políticas: somente a chave de serviço (servidor) acessa. O navegador nunca lê esta tabela diretamente;
-- a consulta de assinatura passa pelo endpoint /api/subscription, com a sessão do usuário.

create table if not exists elite_subscriptions (
  email text primary key,
  plano text not null default 'mensal', -- 'vitalicio', 'mensal' ou 'trial'
  status text not null default 'ativa', -- 'ativa', 'cancelada', 'expirada', 'inadimplente'
  expira_em timestamptz, -- fim do período pago (só vale para plano mensal)
  origem text, -- 'cakto' ou 'manual'
  valor_contratado_centavos integer, -- valor mensal contratado da pessoa (preço travado enquanto a assinatura estiver ativa)
  updated_at timestamptz default now()
);

-- Aditivo para bancos já criados (2026-12-08, regras de preço do Neto):
-- vitalício (pagamento único) nunca é cobrado de novo nem travado; mensal
-- guarda o valor contratado e mantém esse valor enquanto estiver ativa.
-- Preço novo entra por novo link de checkout, só para assinantes novos.
alter table elite_subscriptions add column if not exists valor_contratado_centavos integer;
create index if not exists elite_subscriptions_status on elite_subscriptions (status, expira_em);

alter table elite_subscriptions enable row level security;

-- MIGRAÇÃO ÚNICA (rode uma só vez, depois que a tabela existir, e só quando for ligar a trava):
-- quem já tem conta no sistema fica com plano vitalício e ninguém perde acesso.
-- insert into elite_subscriptions (email, plano, status, origem)
-- select email, 'vitalicio', 'ativa', 'migracao' from auth.users
-- on conflict (email) do nothing;

-- CONVITE DE TESTE (rode para cada convidado, trocando o e-mail):
-- insert into elite_subscriptions (email, plano, status, expira_em, origem)
-- values ('convidado@empresa.com', 'trial', 'ativa', now() + interval '30 days', 'convite')
-- on conflict (email) do nothing;
-- Nunca sobrescreve quem já tem plano: o teste só existe quando não há registro.
-- Ao vencer os 30 dias, o login trava e mostra o link de renovação.
