-- Elite 360: página pública de agendamento (vitrine + reservas), isolada por e-mail do dono.
-- Aditivo e retrocompatível: não altera nenhuma tabela existente. Execute uma vez no SQL Editor do Supabase.
-- RLS ativado sem políticas: somente a chave de serviço (servidor) acessa. A página pública
-- nunca lê o banco direto: tudo passa pelo endpoint /api/agendamento, que valida o horário
-- livre no servidor (sem agendamento duplicado) e nunca expõe dados de outros clientes.
-- A vitrine guarda só o necessário para agendar: nome da empresa, serviços, expediente e os
-- horários ocupados dos próximos 14 dias (sem nomes de clientes).

create table if not exists elite_paginas_agendamento (
  slug text primary key, -- endereço público da página, ex.: clinica-luz
  email text not null, -- dono da página (login do sistema)
  vitrine jsonb not null default '{}'::jsonb, -- empresa, nicho, servicos, expediente, ocupados
  publicado boolean not null default true,
  updated_at timestamptz default now()
);
create index if not exists elite_paginas_agendamento_email on elite_paginas_agendamento (email);

create table if not exists elite_reservas_publicas (
  id bigint generated always as identity primary key,
  slug text not null references elite_paginas_agendamento (slug) on delete cascade,
  nome text not null,
  tel text,
  servico text,
  data date not null,
  hora text not null, -- HH:MM
  processada boolean not null default false, -- vira agenda + lead quando o dono abre o sistema
  created_at timestamptz default now()
);
create index if not exists elite_reservas_publicas_slug on elite_reservas_publicas (slug, processada, created_at);

alter table elite_paginas_agendamento enable row level security;
alter table elite_reservas_publicas enable row level security;
