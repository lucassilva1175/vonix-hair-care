-- Passos do cliente e avisos de venda da YouShop. Rode uma vez no editor SQL do Supabase / Lovable Cloud.
-- Não guarda nome, e-mail, telefone, CPF nem endereço. "comprador" é um resumo embaralhado, só para saber se é a 1ª compra.
create table if not exists public.jornada_passos (
  id bigint generated always as identity primary key,
  visitante text,
  pedido text,
  tipo text not null,
  caminho text,
  produto text,
  valor numeric,
  utm jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now(),
  unique (pedido, tipo)
);

create index if not exists jornada_passos_visitante_idx on public.jornada_passos (visitante, criado_em desc);
create index if not exists jornada_passos_data_idx on public.jornada_passos (criado_em desc);

create table if not exists public.jornada_pedidos (
  pedido text primary key,
  visitante text,
  situacao text not null,
  valor numeric,
  forma text,
  itens jsonb not null default '[]'::jsonb,
  utm jsonb not null default '{}'::jsonb,
  comprador text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists jornada_pedidos_data_idx on public.jornada_pedidos (atualizado_em desc);

-- Ninguém lê nem escreve direto pelo navegador: só o servidor do site, com a chave de serviço.
alter table public.jornada_passos enable row level security;
alter table public.jornada_pedidos enable row level security;
revoke all on public.jornada_passos, public.jornada_pedidos from anon, authenticated;
grant all on public.jornada_passos, public.jornada_pedidos to service_role;
