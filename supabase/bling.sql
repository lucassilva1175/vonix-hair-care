-- Ligação do Bling: guarda a chave de renovação, que o Bling troca a cada uso.
-- Rode uma vez no editor SQL do Supabase / Lovable Cloud.
create table if not exists public.loja_ligacoes (
  nome text primary key,
  dados jsonb not null,
  atualizado_em timestamptz not null default now()
);

-- Ninguém lê nem escreve pelo navegador: só o servidor do site, com a chave de serviço.
alter table public.loja_ligacoes enable row level security;
revoke all on public.loja_ligacoes from anon, authenticated;
grant all on public.loja_ligacoes to service_role;
