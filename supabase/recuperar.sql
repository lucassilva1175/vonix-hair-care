-- Contato de quem tentou ou fez uma compra, para as telas "Recuperar vendas" e "Jornada do cliente". Rode uma vez no editor SQL do Supabase / Lovable Cloud.
-- Guarda só nome, WhatsApp, produto, valor, frete, forma, situação, motivo e o código da visita. Nunca CPF, e-mail, endereço ou cartão. Apagado após 90 dias.
create table if not exists public.recuperar_vendas (
  chave text primary key,
  pedido text,
  nome text not null,
  whatsapp text not null,
  produto text not null default '',
  valor numeric,
  situacao text not null,
  motivo text not null default '',
  forma text not null default '',
  frete numeric,
  -- Código sorteado de quem aceitou o aviso: liga o pedido aos passos na Jornada do cliente.
  visitante text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists recuperar_vendas_data_idx on public.recuperar_vendas (atualizado_em desc);

-- Ninguém lê nem escreve pelo navegador: só o servidor do site, com a chave de serviço.
alter table public.recuperar_vendas enable row level security;
revoke all on public.recuperar_vendas from anon, authenticated;
grant all on public.recuperar_vendas to service_role;
