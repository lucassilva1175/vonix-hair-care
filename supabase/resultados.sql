-- Galeria "Resultados reais" (docs/RESULTADOS-REAIS.md). Rode no editor SQL do Supabase / Lovable Cloud.
-- Só cria o que falta: pode rodar de novo sem perder nada. Não mexe em nenhuma tabela que já existia.
-- Tudo entra e sai por funções com um único argumento "p" (jsonb), chamadas só pelo servidor do site (service_role).

-- ---------------------------------------------------------------- tabelas

-- Prova da autorização: privada, nunca sai numa função pública.
create table if not exists public.resultados_autorizacoes (
  id bigint generated always as identity primary key,
  -- Onde a prova está guardada ("termo 014", "conversa de 12/01, pasta X"). Nunca o conteúdo da conversa.
  referencia text not null check (length(btrim(referencia)) between 3 and 200),
  situacao text not null default 'pendente' check (situacao in ('pendente', 'valida', 'revogada')),
  obtida_em date,
  responsavel text not null default '',
  pessoas_retratadas text not null default '',
  canais text[] not null default '{}' check (canais <@ array['site', 'redes', 'anuncios']),
  validade date,
  nome_autorizado boolean not null default false,
  restricoes text not null default '',
  -- Imagem das pessoas, conteúdo de terceiros e música conferidos.
  direitos_revisados boolean not null default false,
  revogada_em timestamptz,
  criado_por text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  versao int not null default 1
);
create unique index if not exists resultados_autorizacoes_ref_idx on public.resultados_autorizacoes (lower(btrim(referencia)));

-- Pessoa de quem veio o material. O nome interno é privado; o crédito só aparece com autorização de nome.
create table if not exists public.resultados_autorias (
  id bigint generated always as identity primary key,
  chave text not null unique,
  nome_interno text not null default '',
  credito_publico text not null default '',
  anonima boolean not null default true,
  criado_em timestamptz not null default now()
);

create table if not exists public.resultados_arquivos (
  id bigint generated always as identity primary key,
  checksum text not null unique check (checksum ~ '^[0-9a-f]{64}$'),
  formato text not null check (formato in ('foto', 'video')),
  nome_original text not null default '',
  tipo_real text not null default '',
  bytes bigint not null default 0,
  largura int,
  altura int,
  duracao_ms int,
  estado text not null default 'aguardando_envio' check (estado in ('aguardando_envio', 'na_fila', 'processando', 'pronto', 'erro', 'recusado')),
  erro text not null default '',
  -- Original na pasta privada; as cópias que o site mostra ficam em "versoes".
  caminho text not null default '',
  versoes jsonb not null default '[]'::jsonb,
  origem_legada text not null default '',
  criado_por text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists resultados_arquivos_nome_idx on public.resultados_arquivos (lower(nome_original));
create index if not exists resultados_arquivos_estado_idx on public.resultados_arquivos (estado) where estado <> 'pronto';

create table if not exists public.resultados_publicacoes (
  id bigint generated always as identity primary key,
  publico text collate "C" not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
  chave_origem text unique,
  formato text not null check (formato in ('foto', 'video')),
  tipo text not null default 'resultado' check (tipo in ('resultado', 'aplicacao', 'comparacao', 'recebido', 'embalagem', 'outro')),
  -- Antes e depois só vale com arquivos da mesma pessoa e sequência documentada.
  par_validado boolean not null default false,
  par_prova text not null default '',
  legenda text not null default '',
  relato text not null default '',
  texto_alternativo text not null default '',
  transcricao text not null default '',
  tempo_uso text not null default '',
  vinculo text not null default 'desconhecido' check (vinculo in ('desconhecido', 'nenhum', 'afiliada', 'recebido', 'afiliada_recebido', 'pago')),
  autoria_id bigint references public.resultados_autorias (id),
  autorizacao_id bigint references public.resultados_autorizacoes (id),
  capa_id bigint references public.resultados_arquivos (id),
  foco_x smallint not null default 50 check (foco_x between 0 and 100),
  foco_y smallint not null default 50 check (foco_y between 0 and 100),
  bloqueios text[] not null default '{}' check (bloqueios <@ array['sensivel', 'menor', 'titularidade', 'musica']),
  situacao text not null default 'rascunho' check (situacao in ('rascunho', 'em_revisao', 'aprovado', 'publicado', 'rejeitado', 'arquivado', 'retirado')),
  motivo text not null default '',
  permite_destaque boolean not null default false,
  prioridade int not null default 0 check (prioridade between 0 and 100),
  publicado_em timestamptz,
  retirado_em timestamptz,
  anotacao text not null default '',
  -- Para onde a foto levava na grade antiga. Guardado como estava, sem virar indicação de uso.
  vinculo_antigo jsonb,
  -- Mudança pedida pela equipe numa publicação já aprovada: espera a revisão.
  proposta jsonb,
  proposta_por text not null default '',
  -- Calculados pelas funções abaixo.
  pronta boolean not null default false,
  busca tsvector not null default ''::tsvector,
  versao int not null default 1,
  criado_por text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (situacao <> 'publicado' or publicado_em is not null)
);
create index if not exists resultados_pub_recentes_idx on public.resultados_publicacoes (publicado_em desc, publico desc) where situacao = 'publicado' and pronta;
create index if not exists resultados_pub_destaque_idx on public.resultados_publicacoes (prioridade desc, publicado_em desc, publico desc) where situacao = 'publicado' and pronta;
create index if not exists resultados_pub_busca_idx on public.resultados_publicacoes using gin (busca);
create index if not exists resultados_pub_situacao_idx on public.resultados_publicacoes (situacao, id desc);
create index if not exists resultados_pub_autorizacao_idx on public.resultados_publicacoes (autorizacao_id);
create index if not exists resultados_pub_autoria_idx on public.resultados_publicacoes (autoria_id);

create table if not exists public.resultados_publicacao_arquivos (
  publicacao_id bigint not null references public.resultados_publicacoes (id),
  arquivo_id bigint not null references public.resultados_arquivos (id),
  papel text not null default 'principal' check (papel in ('principal', 'antes', 'depois', 'extra')),
  ordem smallint not null default 0,
  primary key (publicacao_id, arquivo_id)
);
create index if not exists resultados_pub_arq_arquivo_idx on public.resultados_publicacao_arquivos (arquivo_id);

create table if not exists public.resultados_publicacao_produtos (
  publicacao_id bigint not null references public.resultados_publicacoes (id),
  slug text not null check (slug ~ '^[a-z0-9-]{1,120}$'),
  uso text not null default 'usado' check (uso in ('usado', 'apresentado')),
  confirmado boolean not null default false,
  ordem smallint not null default 0,
  primary key (publicacao_id, slug)
);
create index if not exists resultados_pub_prod_slug_idx on public.resultados_publicacao_produtos (slug, publicacao_id) where confirmado;

create table if not exists public.resultados_publicacao_etiquetas (
  publicacao_id bigint not null references public.resultados_publicacoes (id),
  grupo text not null check (grupo in ('origem', 'objetivo', 'textura')),
  valor text not null check (valor ~ '^[a-z0-9-]{1,60}$'),
  primary key (publicacao_id, grupo, valor)
);
create index if not exists resultados_pub_etiq_idx on public.resultados_publicacao_etiquetas (grupo, valor, publicacao_id);

create table if not exists public.resultados_destaques (
  posicao smallint primary key check (posicao between 1 and 6),
  publicacao_id bigint not null unique references public.resultados_publicacoes (id),
  por text not null default '',
  em timestamptz not null default now()
);

-- O que foi retirado não volta sozinho numa importação, nem pela chave nem pelo arquivo.
create table if not exists public.resultados_retiradas (
  id bigint generated always as identity primary key,
  publicacao_id bigint references public.resultados_publicacoes (id),
  chave_origem text,
  checksum text,
  origem_legada text not null default '',
  motivo text not null default '',
  em timestamptz not null default now()
);
create index if not exists resultados_retiradas_chave_idx on public.resultados_retiradas (chave_origem);
create index if not exists resultados_retiradas_checksum_idx on public.resultados_retiradas (checksum);

create table if not exists public.resultados_importacoes (
  id bigint generated always as identity primary key,
  origem text not null check (origem in ('planilha', 'legado')),
  nome text not null default '',
  resumo jsonb not null default '{}'::jsonb,
  por text not null default '',
  em timestamptz not null default now()
);
create table if not exists public.resultados_importacao_linhas (
  importacao_id bigint not null references public.resultados_importacoes (id),
  linha int not null,
  chave text not null default '',
  resultado text not null check (resultado in ('importada', 'vinculada', 'pendente', 'erro')),
  motivo text not null default '',
  publicacao_id bigint references public.resultados_publicacoes (id),
  primary key (importacao_id, linha)
);

create table if not exists public.resultados_fila (
  id bigint generated always as identity primary key,
  arquivo_id bigint not null unique references public.resultados_arquivos (id),
  estado text not null default 'pendente' check (estado in ('pendente', 'andando', 'feita', 'falhou')),
  tentativas int not null default 0,
  proxima_em timestamptz not null default now(),
  travada_ate timestamptz,
  erro text not null default '',
  atualizado_em timestamptz not null default now()
);
create index if not exists resultados_fila_estado_idx on public.resultados_fila (estado, proxima_em);

create table if not exists public.resultados_equipe (
  id bigint generated always as identity primary key,
  nome text not null unique check (length(btrim(nome)) between 2 and 60),
  papel text not null check (papel in ('operador', 'revisor', 'administrador')),
  codigo_hash text not null unique,
  ativo boolean not null default true,
  -- Trocar o código ou desligar a pessoa derruba as entradas antigas dela.
  geracao int not null default 1,
  criado_em timestamptz not null default now(),
  ultimo_acesso timestamptz
);

create table if not exists public.resultados_auditoria (
  id bigint generated always as identity primary key,
  em timestamptz not null default now(),
  quem text not null,
  papel text not null,
  acao text not null,
  publicacao_id bigint references public.resultados_publicacoes (id),
  motivo text not null default '',
  mudancas jsonb not null default '{}'::jsonb
);
create index if not exists resultados_auditoria_pub_idx on public.resultados_auditoria (publicacao_id, id desc);

-- ---------------------------------------------------------------- cálculos internos

create or replace function public.resultados_normaliza(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select translate(lower(coalesce(t, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')
$$;

create or replace function public.resultados_lista_de(p jsonb, campo text) returns text[]
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p -> campo) = 'array'
    then array(select distinct x from jsonb_array_elements_text(p -> campo) x where x <> '') else '{}'::text[] end
$$;

create or replace function public.resultados_hoje() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- Refaz "pronta" (mídia que toca e par completo) e o texto da busca. Só produto confirmado entra na busca.
create or replace function public.resultados_recalcula(ids bigint[]) returns void
language sql set search_path = '' as $$
  update public.resultados_publicacoes p set
    pronta = coalesce((
      select count(*) > 0 and bool_and(a.estado = 'pronto')
        and (p.tipo <> 'comparacao' or (p.par_validado and count(*) filter (where pa.papel = 'antes') = 1 and count(*) filter (where pa.papel = 'depois') = 1))
      from public.resultados_publicacao_arquivos pa join public.resultados_arquivos a on a.id = pa.arquivo_id
      where pa.publicacao_id = p.id), false),
    busca = to_tsvector('pg_catalog.simple', public.resultados_normaliza(concat_ws(' ', p.legenda, p.relato,
      (select string_agg(replace(x.slug, '-', ' '), ' ') from public.resultados_publicacao_produtos x where x.publicacao_id = p.id and x.confirmado),
      (select string_agg(replace(e.valor, '-', ' '), ' ') from public.resultados_publicacao_etiquetas e where e.publicacao_id = p.id and e.grupo in ('objetivo', 'textura')),
      case when p.tipo = 'comparacao' then 'antes e depois' end)))
  where p.id = any (ids)
$$;

create or replace function public.resultados_ao_mudar_ligacao() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform public.resultados_recalcula(array[case when tg_op = 'DELETE' then old.publicacao_id else new.publicacao_id end]);
  return null;
end $$;
create or replace function public.resultados_ao_mudar_arquivo() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform public.resultados_recalcula(array(select publicacao_id from public.resultados_publicacao_arquivos where arquivo_id = new.id));
  return null;
end $$;
create or replace function public.resultados_ao_mudar_texto() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform public.resultados_recalcula(array[new.id]);
  return null;
end $$;

drop trigger if exists resultados_pub_arq_calc on public.resultados_publicacao_arquivos;
create trigger resultados_pub_arq_calc after insert or update or delete on public.resultados_publicacao_arquivos
  for each row execute function public.resultados_ao_mudar_ligacao();
drop trigger if exists resultados_pub_prod_calc on public.resultados_publicacao_produtos;
create trigger resultados_pub_prod_calc after insert or update or delete on public.resultados_publicacao_produtos
  for each row execute function public.resultados_ao_mudar_ligacao();
drop trigger if exists resultados_pub_etiq_calc on public.resultados_publicacao_etiquetas;
create trigger resultados_pub_etiq_calc after insert or update or delete on public.resultados_publicacao_etiquetas
  for each row execute function public.resultados_ao_mudar_ligacao();
drop trigger if exists resultados_arq_calc on public.resultados_arquivos;
create trigger resultados_arq_calc after update of estado on public.resultados_arquivos
  for each row execute function public.resultados_ao_mudar_arquivo();
drop trigger if exists resultados_pub_calc on public.resultados_publicacoes;
create trigger resultados_pub_calc after insert or update of tipo, par_validado, legenda, relato on public.resultados_publicacoes
  for each row execute function public.resultados_ao_mudar_texto();

-- A única porta para o público: publicada, com mídia pronta, sem bloqueio e com autorização válida hoje para o site.
create or replace view public.resultados_aptas with (security_invoker = true) as
  select p.* from public.resultados_publicacoes p
  where p.situacao = 'publicado' and p.pronta and p.publicado_em <= now()
    and p.bloqueios = '{}'::text[] and p.vinculo <> 'desconhecido'
    and exists (
      select 1 from public.resultados_autorizacoes a
      where a.id = p.autorizacao_id and a.situacao = 'valida' and a.direitos_revisados
        and 'site' = any (a.canais) and (a.validade is null or a.validade >= public.resultados_hoje()))
    -- Foto ou vídeo retirado não continua no ar por outra publicação que use o mesmo arquivo.
    and not exists (
      select 1 from public.resultados_publicacao_arquivos pa
        join public.resultados_arquivos f on f.id = pa.arquivo_id
        join public.resultados_retiradas t on t.checksum = f.checksum
      where pa.publicacao_id = p.id);

-- O que ainda impede a publicação de aparecer (códigos; o painel traduz).
create or replace function public.resultados_impedimentos(pub public.resultados_publicacoes) returns text[]
language plpgsql stable set search_path = '' as $$
declare
  a public.resultados_autorizacoes;
  r text[] := '{}';
begin
  if not exists (select 1 from public.resultados_publicacao_arquivos where publicacao_id = pub.id) then r := r || 'sem_arquivo'::text;
  elsif exists (select 1 from public.resultados_publicacao_arquivos pa join public.resultados_arquivos f on f.id = pa.arquivo_id
                where pa.publicacao_id = pub.id and f.estado <> 'pronto') then r := r || 'arquivo_pendente'::text;
  elsif not pub.pronta then r := r || 'par_incompleto'::text; end if;
  if exists (select 1 from public.resultados_publicacao_arquivos pa join public.resultados_arquivos f on f.id = pa.arquivo_id
             join public.resultados_retiradas t on t.checksum = f.checksum where pa.publicacao_id = pub.id) then r := r || 'arquivo_retirado'::text; end if;
  if pub.vinculo = 'desconhecido' then r := r || 'vinculo_desconhecido'::text; end if;
  if btrim(pub.texto_alternativo) = '' then r := r || 'sem_texto_alternativo'::text; end if;
  if not exists (select 1 from public.resultados_publicacao_etiquetas where publicacao_id = pub.id and grupo = 'origem') then r := r || 'sem_origem'::text; end if;
  if pub.bloqueios <> '{}'::text[] then r := r || 'bloqueada'::text; end if;
  if pub.autorizacao_id is null then r := r || 'sem_autorizacao'::text;
  else
    select * into a from public.resultados_autorizacoes where id = pub.autorizacao_id;
    if a.situacao = 'revogada' then r := r || 'autorizacao_revogada'::text;
    elsif a.situacao = 'pendente' then r := r || 'autorizacao_pendente'::text; end if;
    if a.validade < public.resultados_hoje() then r := r || 'autorizacao_vencida'::text; end if;
    if not 'site' = any (a.canais) then r := r || 'autorizacao_sem_site'::text; end if;
    if not a.direitos_revisados then r := r || 'direitos_nao_revisados'::text; end if;
  end if;
  return r;
end $$;

create or replace function public.resultados_registra(ator jsonb, qual text, pub bigint, por text, o_que jsonb) returns void
language sql set search_path = '' as $$
  insert into public.resultados_auditoria (quem, papel, acao, publicacao_id, motivo, mudancas)
  values (coalesce(ator ->> 'nome', '?'), coalesce(ator ->> 'papel', '?'), qual, pub, coalesce(por, ''), coalesce(o_que, '{}'::jsonb))
$$;

-- ---------------------------------------------------------------- leitura pública

-- Cartão: só campo público, escrito um por um.
create or replace function public.resultados_cartao(p public.resultados_publicacoes) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', p.publico, 'formato', p.formato, 'tipo', p.tipo, 'vinculo', p.vinculo,
    'alt', p.texto_alternativo, 'foco', jsonb_build_array(p.foco_x, p.foco_y),
    'v', extract(epoch from p.atualizado_em)::bigint,
    'credito', (select case when not t.anonima and a.nome_autorizado then nullif(btrim(t.credito_publico), '') end
      from public.resultados_autorias t, public.resultados_autorizacoes a where t.id = p.autoria_id and a.id = p.autorizacao_id),
    'duracao', (select max(f.duracao_ms) from public.resultados_publicacao_arquivos pa join public.resultados_arquivos f on f.id = pa.arquivo_id
      where pa.publicacao_id = p.id and f.formato = 'video'),
    'capas', (select coalesce(jsonb_agg((v ->> 'largura')::int order by (v ->> 'largura')::int), '[]'::jsonb)
      from public.resultados_arquivos f, jsonb_array_elements(f.versoes) v
      where f.id = coalesce(p.capa_id, (select pa.arquivo_id from public.resultados_publicacao_arquivos pa where pa.publicacao_id = p.id
        order by (pa.papel = 'depois') desc, pa.ordem, pa.arquivo_id limit 1)) and v ->> 'nome' like 'capa-%'),
    'origens', (select coalesce(jsonb_agg(e.valor order by e.valor), '[]'::jsonb) from public.resultados_publicacao_etiquetas e where e.publicacao_id = p.id and e.grupo = 'origem'),
    'produtos', (select coalesce(jsonb_agg(jsonb_build_object('slug', x.slug, 'uso', x.uso) order by x.ordem, x.slug), '[]'::jsonb)
      from public.resultados_publicacao_produtos x where x.publicacao_id = p.id and x.confirmado))
$$;

-- p: formato, par, produtos[], objetivos[], texturas[], origens[], palavras[], slugs[] (nomes achados no catálogo), ordem, limite, cursor{prioridade,em,id}, contar
create or replace function public.resultados_lista(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  lim int := least(greatest(coalesce((p ->> 'limite')::int, 24), 1), 48);
  recentes boolean := coalesce(p ->> 'ordem', '') = 'recentes';
  onde text := '';
  apos text := '';
  produtos text[] := public.resultados_lista_de(p, 'produtos');
  objetivos text[] := public.resultados_lista_de(p, 'objetivos');
  texturas text[] := public.resultados_lista_de(p, 'texturas');
  origens text[] := public.resultados_lista_de(p, 'origens');
  slugs text[] := public.resultados_lista_de(p, 'slugs');
  palavras text[] := public.resultados_lista_de(p, 'palavras');
  q text;
  cur jsonb := p -> 'cursor';
  itens jsonb;
  total bigint;
  ultimo jsonb;
begin
  if p ->> 'formato' in ('foto', 'video') then onde := onde || format(' and p.formato = %L', p ->> 'formato'); end if;
  if coalesce((p ->> 'par')::boolean, false) then onde := onde || ' and p.tipo = ''comparacao'' and p.par_validado'; end if;
  if produtos <> '{}' then onde := onde || ' and p.id in (select x.publicacao_id from public.resultados_publicacao_produtos x where x.confirmado and x.slug = any ($1))'; end if;
  if objetivos <> '{}' then onde := onde || ' and p.id in (select e.publicacao_id from public.resultados_publicacao_etiquetas e where e.grupo = ''objetivo'' and e.valor = any ($2))'; end if;
  if texturas <> '{}' then onde := onde || ' and p.id in (select e.publicacao_id from public.resultados_publicacao_etiquetas e where e.grupo = ''textura'' and e.valor = any ($3))'; end if;
  if origens <> '{}' then onde := onde || ' and p.id in (select e.publicacao_id from public.resultados_publicacao_etiquetas e where e.grupo = ''origem'' and e.valor = any ($4))'; end if;
  if palavras <> '{}' then
    select string_agg(w || ':*', ' & ') into q from unnest(palavras) w where w ~ '^[a-z0-9]{1,40}$';
    if q is null and slugs = '{}' then return jsonb_build_object('itens', '[]'::jsonb, 'proximo', null, 'total', 0); end if;
    onde := onde || ' and (p.busca @@ $5::tsquery' || case when slugs <> '{}'
      then ' or p.id in (select x.publicacao_id from public.resultados_publicacao_produtos x where x.confirmado and x.slug = any ($6))' else '' end || ')';
  end if;
  if jsonb_typeof(cur) = 'object' then
    apos := case when recentes then ' and (p.publicado_em, p.publico) < ($8, $9)' else ' and (p.prioridade, p.publicado_em, p.publico) < ($7, $8, $9)' end;
  elsif coalesce((p ->> 'contar')::boolean, false) then
    execute 'select count(*) from public.resultados_aptas p where true' || onde into total using produtos, objetivos, texturas, origens, coalesce(q, ''), slugs;
  end if;

  execute 'with pagina as (select p.id from public.resultados_aptas p where true' || onde || apos
    || ' order by ' || case when recentes then '' else 'p.prioridade desc, ' end || 'p.publicado_em desc, p.publico desc limit $10)'
    || ' select coalesce(jsonb_agg(public.resultados_cartao(q) || jsonb_build_object(''_c'', jsonb_build_object(''prioridade'', q.prioridade, ''em'', q.publicado_em, ''id'', q.publico))'
    || ' order by ' || case when recentes then '' else 'q.prioridade desc, ' end || 'q.publicado_em desc, q.publico desc), ''[]''::jsonb) from pagina join public.resultados_publicacoes q on q.id = pagina.id'
  into itens
  using produtos, objetivos, texturas, origens, coalesce(q, ''), slugs,
    coalesce((cur ->> 'prioridade')::int, 0), (cur ->> 'em')::timestamptz, coalesce(cur ->> 'id', ''), lim + 1;

  if jsonb_array_length(itens) > lim then
    itens := itens - lim;
    ultimo := itens -> (lim - 1) -> '_c';
  end if;
  return jsonb_build_object('itens', (select coalesce(jsonb_agg(i - '_c' order by n), '[]'::jsonb) from jsonb_array_elements(itens) with ordinality t(i, n)),
    'proximo', ultimo, 'total', total);
end $$;

create or replace function public.resultados_detalhe(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.resultados_cartao(a) || jsonb_build_object(
    'legenda', a.legenda, 'relato', a.relato, 'transcricao', a.transcricao, 'tempoUso', a.tempo_uso, 'publicadoEm', a.publicado_em,
    'objetivos', (select coalesce(jsonb_agg(e.valor order by e.valor), '[]'::jsonb) from public.resultados_publicacao_etiquetas e where e.publicacao_id = a.id and e.grupo = 'objetivo'),
    'texturas', (select coalesce(jsonb_agg(e.valor order by e.valor), '[]'::jsonb) from public.resultados_publicacao_etiquetas e where e.publicacao_id = a.id and e.grupo = 'textura'),
    'arquivos', (select jsonb_agg(jsonb_build_object('n', t.n, 'papel', t.papel, 'formato', t.formato, 'largura', t.largura, 'altura', t.altura, 'duracao', t.duracao_ms,
        'versoes', (select jsonb_agg(jsonb_build_object('nome', v ->> 'nome', 'largura', (v ->> 'largura')::int)) from jsonb_array_elements(t.versoes) v)) order by t.n)
      from (select row_number() over (order by pa.ordem, pa.arquivo_id) n, pa.papel, f.formato, f.largura, f.altura, f.duracao_ms, f.versoes
        from public.resultados_publicacao_arquivos pa join public.resultados_arquivos f on f.id = pa.arquivo_id where pa.publicacao_id = a.id) t))
  from public.resultados_publicacoes a where a.id = (select x.id from public.resultados_aptas x where x.publico = p ->> 'id')
$$;

-- Caminho interno do arquivo, só enquanto a publicação pode aparecer. Conferido a cada pedido de foto ou vídeo.
-- p: id, n (0 = capa; 1.. = arquivo do detalhe), versao
create or replace function public.resultados_midia(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('caminho', v ->> 'caminho', 'mime', v ->> 'mime', 'arquivo', f.id)
  from public.resultados_aptas a
  join lateral (
    select f.id, f.versoes from public.resultados_arquivos f
    where f.id = case when (p ->> 'n')::int = 0
      then coalesce(a.capa_id, (select pa.arquivo_id from public.resultados_publicacao_arquivos pa where pa.publicacao_id = a.id order by (pa.papel = 'depois') desc, pa.ordem, pa.arquivo_id limit 1))
      else (select pa.arquivo_id from public.resultados_publicacao_arquivos pa where pa.publicacao_id = a.id order by pa.ordem, pa.arquivo_id offset greatest((p ->> 'n')::int - 1, 0) limit 1) end
  ) f on true
  cross join lateral jsonb_array_elements(f.versoes) v
  where a.publico = p ->> 'id' and v ->> 'nome' = p ->> 'versao'
  limit 1
$$;

-- Início: posições escolhidas no painel e, se sobrar espaço, as mais recentes com variedade de pessoa, produto e formato.
create or replace function public.resultados_inicio(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  lim int := least(greatest(coalesce((p ->> 'limite')::int, 6), 1), 6);
  ids bigint[] := '{}';
  autores bigint[] := '{}';
  prods text[] := '{}';
  fotos int := 0;
  videos int := 0;
  embalagens int := 0;
  volta int;
  c record;
begin
  for c in select a.id, a.autoria_id, a.formato, a.tipo, d.posicao,
      array(select x.slug from public.resultados_publicacao_produtos x where x.publicacao_id = a.id and x.confirmado) slugs
    from public.resultados_destaques d join public.resultados_aptas a on a.id = d.publicacao_id
    where a.permite_destaque order by d.posicao loop
    exit when cardinality(ids) >= lim;
    ids := ids || c.id; autores := autores || c.autoria_id; prods := prods || c.slugs;
    if c.formato = 'foto' then fotos := fotos + 1; else videos := videos + 1; end if;
    if c.tipo = 'embalagem' then embalagens := embalagens + 1; end if;
  end loop;
  -- 1ª volta: tudo variado. 2ª: aceita 2 do mesmo produto. 3ª: completa com o que houver, sem fila de embalagem.
  for volta in 1..3 loop
    exit when cardinality(ids) >= lim;
    for c in select a.id, a.autoria_id, a.formato, a.tipo,
        array(select x.slug from public.resultados_publicacao_produtos x where x.publicacao_id = a.id and x.confirmado) slugs
      from (select * from public.resultados_aptas where permite_destaque order by publicado_em desc, publico desc limit 300) a
      order by case when a.tipo in ('resultado', 'aplicacao', 'comparacao') then 0 when a.tipo = 'embalagem' then 2 else 1 end, a.publicado_em desc, a.publico desc loop
      exit when cardinality(ids) >= lim;
      continue when c.id = any (ids);
      if volta < 3 then
        continue when c.tipo = 'embalagem' or (c.autoria_id is not null and c.autoria_id = any (autores));
        continue when exists (select 1 from unnest(c.slugs) s where (select count(*) from unnest(prods) y where y = s) >= volta);
        continue when volta = 1 and ((c.formato = 'foto' and fotos >= 3) or (c.formato = 'video' and videos >= 3));
      else
        continue when c.tipo = 'embalagem' and embalagens >= 1;
      end if;
      ids := ids || c.id; autores := autores || c.autoria_id; prods := prods || c.slugs;
      if c.formato = 'foto' then fotos := fotos + 1; else videos := videos + 1; end if;
      if c.tipo = 'embalagem' then embalagens := embalagens + 1; end if;
    end loop;
  end loop;
  return (select coalesce(jsonb_agg(public.resultados_cartao(q) order by array_position(ids, q.id)), '[]'::jsonb)
    from public.resultados_publicacoes q where q.id = any (ids));
end $$;

-- Opções de filtro que têm pelo menos uma publicação no ar.
create or replace function public.resultados_filtros(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'produtos', (select coalesce(jsonb_agg(distinct x.slug), '[]'::jsonb) from public.resultados_publicacao_produtos x join public.resultados_aptas a on a.id = x.publicacao_id where x.confirmado),
    'etiquetas', (select coalesce(jsonb_object_agg(g.grupo, g.valores), '{}'::jsonb) from (
      select e.grupo, jsonb_agg(distinct e.valor) valores from public.resultados_publicacao_etiquetas e join public.resultados_aptas a on a.id = e.publicacao_id group by e.grupo) g))
$$;

-- Na volta à grade antiga, o que foi retirado, venceu ou perdeu a autorização continua fora.
create or replace function public.resultados_legado_fora(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  -- O mesmo arquivo podia estar em mais de um lugar da grade antiga: saem todos, inclusive quando a retirada foi feita em outra publicação do mesmo arquivo.
  with antigas as (
    select q.id, q.chave_origem, q.vinculo_antigo, q.situacao in ('rejeitado', 'arquivado') as fora
    from public.resultados_publicacoes q where q.chave_origem like 'legado:%'
  ), proibidas as (
    select q.id from public.resultados_publicacoes q left join public.resultados_autorizacoes a on a.id = q.autorizacao_id
    where q.situacao = 'retirado' or q.bloqueios <> '{}'::text[] or a.validade < public.resultados_hoje()
      or (a.id is not null and (a.situacao <> 'valida' or not 'site' = any (a.canais)))
  ), saem as (
    select g.* from antigas g where g.fora or g.id in (select id from proibidas)
      or exists (select 1 from public.resultados_publicacao_arquivos x join public.resultados_publicacao_arquivos y on y.arquivo_id = x.arquivo_id
        where x.publicacao_id = g.id and y.publicacao_id in (select id from proibidas))
  )
  select coalesce(jsonb_agg(distinct c), '[]'::jsonb) from (
    select chave_origem c from public.resultados_retiradas where chave_origem like 'legado:%'
    union all select chave_origem from saem
    union all select o ->> 'chave' from saem s, jsonb_array_elements(case when jsonb_typeof(s.vinculo_antigo -> 'ocorrencias') = 'array' then s.vinculo_antigo -> 'ocorrencias' else '[]'::jsonb end) o
    where o ->> 'chave' like 'legado:%'
  ) t
$$;

-- ---------------------------------------------------------------- painel

create or replace function public.resultados_adm_item(p public.resultados_publicacoes) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p.publico, 'chave', p.chave_origem, 'formato', p.formato, 'tipo', p.tipo, 'situacao', p.situacao, 'motivo', p.motivo,
    'vinculo', p.vinculo, 'legenda', p.legenda, 'alt', p.texto_alternativo, 'destaque', p.permite_destaque, 'prioridade', p.prioridade, 'bloqueios', to_jsonb(p.bloqueios),
    'versao', p.versao, 'proposta', p.proposta is not null, 'publicadoEm', p.publicado_em, 'criadoEm', p.criado_em, 'antigo', p.vinculo_antigo,
    'impedimentos', to_jsonb(public.resultados_impedimentos(p)),
    'autorizacao', (select jsonb_build_object('id', a.id, 'referencia', a.referencia, 'situacao', a.situacao, 'validade', a.validade) from public.resultados_autorizacoes a where a.id = p.autorizacao_id),
    'autoria', (select t.nome_interno from public.resultados_autorias t where t.id = p.autoria_id),
    'etiquetas', (select coalesce(jsonb_agg(jsonb_build_object('grupo', e.grupo, 'valor', e.valor) order by e.grupo, e.valor), '[]'::jsonb) from public.resultados_publicacao_etiquetas e where e.publicacao_id = p.id),
    'produtos', (select coalesce(jsonb_agg(jsonb_build_object('slug', x.slug, 'uso', x.uso, 'confirmado', x.confirmado) order by x.ordem, x.slug), '[]'::jsonb) from public.resultados_publicacao_produtos x where x.publicacao_id = p.id),
    'arquivos', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'papel', pa.papel, 'formato', f.formato, 'estado', f.estado, 'erro', f.erro, 'nome', f.nome_original, 'duracao', f.duracao_ms,
        'largura', f.largura, 'altura', f.altura, 'usos', (select count(*) from public.resultados_publicacao_arquivos o where o.arquivo_id = f.id)) order by pa.ordem, pa.arquivo_id), '[]'::jsonb)
      from public.resultados_publicacao_arquivos pa join public.resultados_arquivos f on f.id = pa.arquivo_id where pa.publicacao_id = p.id))
$$;

-- p: situacoes[], texto, produto, origem, formato, problema, antes (id interno do cursor), limite
create or replace function public.resultados_adm_lista(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  lim int := least(greatest(coalesce((p ->> 'limite')::int, 40), 1), 100);
  sits text[] := public.resultados_lista_de(p, 'situacoes');
  txt text := public.resultados_normaliza(btrim(coalesce(p ->> 'texto', '')));
  prob text := coalesce(p ->> 'problema', '');
  linhas bigint[];
  total bigint;
begin
  with base as (
    select q.id from public.resultados_publicacoes q left join public.resultados_autorizacoes a on a.id = q.autorizacao_id
    where (sits = '{}' or q.situacao = any (sits))
      and (coalesce(p ->> 'formato', '') = '' or q.formato = p ->> 'formato')
      and (coalesce(p ->> 'produto', '') = '' or exists (select 1 from public.resultados_publicacao_produtos x where x.publicacao_id = q.id and x.slug = p ->> 'produto'))
      and (coalesce(p ->> 'origem', '') = '' or exists (select 1 from public.resultados_publicacao_etiquetas e where e.publicacao_id = q.id and e.grupo = 'origem' and e.valor = p ->> 'origem'))
      and (txt = '' or position(txt in public.resultados_normaliza(concat_ws(' ', q.publico, q.chave_origem, q.legenda, q.texto_alternativo, a.referencia,
        (select t.nome_interno from public.resultados_autorias t where t.id = q.autoria_id),
        (select string_agg(f.nome_original, ' ') from public.resultados_publicacao_arquivos pa join public.resultados_arquivos f on f.id = pa.arquivo_id where pa.publicacao_id = q.id)))) > 0)
      and case prob
        when 'sem_produto' then not exists (select 1 from public.resultados_publicacao_produtos x where x.publicacao_id = q.id and x.confirmado)
        when 'duplicado' then exists (select 1 from public.resultados_publicacao_arquivos pa where pa.publicacao_id = q.id and exists (select 1 from public.resultados_publicacao_arquivos o where o.arquivo_id = pa.arquivo_id and o.publicacao_id <> q.id))
        when 'quebrado' then exists (select 1 from public.resultados_publicacao_arquivos pa join public.resultados_arquivos f on f.id = pa.arquivo_id where pa.publicacao_id = q.id and (f.estado in ('erro', 'recusado') or f.erro <> ''))
        when 'sem_comprovacao' then q.autorizacao_id is null or a.situacao <> 'valida'
        when 'vencendo' then a.situacao = 'valida' and a.validade between public.resultados_hoje() and public.resultados_hoje() + 30
        when 'vencida' then a.situacao = 'revogada' or a.validade < public.resultados_hoje()
        when 'proposta' then q.proposta is not null
        when 'destacavel' then q.permite_destaque and exists (select 1 from public.resultados_aptas ap where ap.id = q.id)
        else true end
  )
  select (select count(*) from base), array(select id from base where p ->> 'antes' is null or id < (p ->> 'antes')::bigint order by id desc limit lim + 1) into total, linhas;
  return jsonb_build_object('total', total, 'antes', case when cardinality(linhas) > lim then linhas[lim] end,
    'itens', (select coalesce(jsonb_agg(public.resultados_adm_item(q) order by q.id desc), '[]'::jsonb) from public.resultados_publicacoes q where q.id = any (linhas[1:lim])));
end $$;

create or replace function public.resultados_adm_totais(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'publicacoes', (select coalesce(jsonb_object_agg(situacao, n), '{}'::jsonb) from (select situacao, count(*) n from public.resultados_publicacoes group by 1) s),
    'arquivos', (select coalesce(jsonb_object_agg(estado, n), '{}'::jsonb) from (select estado, count(*) n from public.resultados_arquivos group by 1) s),
    'noAr', (select count(*) from public.resultados_aptas),
    'aprovadasNaSemana', (select count(distinct publicacao_id) from public.resultados_auditoria where acao = 'aprovar' and em >= now() - interval '7 days'),
    'propostas', (select count(*) from public.resultados_publicacoes where proposta is not null),
    'vencendo', (select count(*) from public.resultados_publicacoes q join public.resultados_autorizacoes a on a.id = q.autorizacao_id
      where q.situacao = 'publicado' and a.situacao = 'valida' and a.validade between public.resultados_hoje() and public.resultados_hoje() + 30),
    'bytes', (select coalesce(sum(bytes), 0) from public.resultados_arquivos),
    'bytesCopias', (select coalesce(sum((v ->> 'bytes')::bigint), 0) from public.resultados_arquivos f, jsonb_array_elements(f.versoes) v))
$$;

create or replace function public.resultados_adm_ficha(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.resultados_adm_item(q) || jsonb_build_object('relato', q.relato, 'transcricao', q.transcricao, 'tempoUso', q.tempo_uso, 'parValidado', q.par_validado, 'parProva', q.par_prova,
    'foco', jsonb_build_array(q.foco_x, q.foco_y), 'capaId', q.capa_id, 'anotacao', q.anotacao, 'propostaDados', q.proposta, 'propostaPor', q.proposta_por,
    'autoriaFicha', (select jsonb_build_object('chave', t.chave, 'nome', t.nome_interno, 'credito', t.credito_publico, 'anonima', t.anonima) from public.resultados_autorias t where t.id = q.autoria_id),
    'historico', (select coalesce(jsonb_agg(jsonb_build_object('em', h.em, 'quem', h.quem, 'acao', h.acao, 'motivo', h.motivo, 'mudancas', h.mudancas) order by h.id desc), '[]'::jsonb)
      from (select * from public.resultados_auditoria where publicacao_id = q.id order by id desc limit 40) h))
  from public.resultados_publicacoes q where q.publico = p ->> 'id'
$$;

-- Grava só os campos que vieram em "dados". Uso interno: quem chama já conferiu papel e versão.
create or replace function public.resultados_aplica(pub bigint, d jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  aut bigint;
  k text;
begin
  if d ? 'autoria' then
    if coalesce(d -> 'autoria' ->> 'chave', '') = '' then aut := null;
    else
      insert into public.resultados_autorias (chave, nome_interno, credito_publico, anonima)
      values (public.resultados_normaliza(btrim(d -> 'autoria' ->> 'chave')), coalesce(d -> 'autoria' ->> 'nome', ''), coalesce(d -> 'autoria' ->> 'credito', ''), coalesce((d -> 'autoria' ->> 'anonima')::boolean, true))
      -- Pessoa já cadastrada vale para várias publicações: só quem revisa, editando aqui no painel, muda o nome, o crédito ou o anonimato.
      on conflict (chave) do update set
        nome_interno = case when d -> 'autoria' ->> 'alterar' = 'true' then excluded.nome_interno else public.resultados_autorias.nome_interno end,
        credito_publico = case when d -> 'autoria' ->> 'alterar' = 'true' then excluded.credito_publico else public.resultados_autorias.credito_publico end,
        -- Esconder o nome o operador também pode; mostrar, só quem revisa.
        anonima = case when d -> 'autoria' ->> 'alterar' = 'true' then excluded.anonima
          else public.resultados_autorias.anonima or d -> 'autoria' ->> 'esconder' is not distinct from 'true' end
      returning id into aut;
    end if;
    update public.resultados_publicacoes set autoria_id = aut where id = pub;
  end if;
  update public.resultados_publicacoes set
    tipo = coalesce(d ->> 'tipo', tipo),
    legenda = coalesce(d ->> 'legenda', legenda), relato = coalesce(d ->> 'relato', relato), texto_alternativo = coalesce(d ->> 'alt', texto_alternativo),
    transcricao = coalesce(d ->> 'transcricao', transcricao), tempo_uso = coalesce(d ->> 'tempoUso', tempo_uso), vinculo = coalesce(d ->> 'vinculo', vinculo),
    par_validado = coalesce((d ->> 'parValidado')::boolean, par_validado), par_prova = coalesce(d ->> 'parProva', par_prova),
    foco_x = coalesce((d -> 'foco' ->> 0)::smallint, foco_x), foco_y = coalesce((d -> 'foco' ->> 1)::smallint, foco_y),
    capa_id = case when d ? 'capaId' then (select pa.arquivo_id from public.resultados_publicacao_arquivos pa where pa.publicacao_id = pub and pa.arquivo_id = (d ->> 'capaId')::bigint) else capa_id end,
    bloqueios = case when d ? 'bloqueios' then public.resultados_lista_de(d, 'bloqueios') else bloqueios end,
    anotacao = coalesce(d ->> 'anotacao', anotacao), permite_destaque = coalesce((d ->> 'destaque')::boolean, permite_destaque), prioridade = coalesce((d ->> 'prioridade')::int, prioridade),
    autorizacao_id = case when d ? 'autorizacaoId' then (d ->> 'autorizacaoId')::bigint else autorizacao_id end,
    versao = versao + 1, atualizado_em = now()
  where id = pub;
  -- Antes e depois exige a prova da sequência escrita.
  update public.resultados_publicacoes set par_validado = false where id = pub and par_validado and (tipo <> 'comparacao' or btrim(par_prova) = '');
  if d ? 'papeis' then
    update public.resultados_publicacao_arquivos pa set papel = x ->> 'papel', ordem = n
    from jsonb_array_elements(d -> 'papeis') with ordinality t(x, n) where pa.publicacao_id = pub and pa.arquivo_id = (x ->> 'arquivo')::bigint;
  end if;
  if d ? 'produtos' then
    delete from public.resultados_publicacao_produtos where publicacao_id = pub and slug not in (select x ->> 'slug' from jsonb_array_elements(d -> 'produtos') x);
    insert into public.resultados_publicacao_produtos (publicacao_id, slug, uso, confirmado, ordem)
    select pub, x ->> 'slug', coalesce(x ->> 'uso', 'usado'), coalesce((x ->> 'confirmado')::boolean, false), n from jsonb_array_elements(d -> 'produtos') with ordinality t(x, n)
    on conflict (publicacao_id, slug) do update set uso = excluded.uso, confirmado = excluded.confirmado, ordem = excluded.ordem;
  end if;
  foreach k in array array['origem', 'objetivo', 'textura'] loop
    if d ? k then
      delete from public.resultados_publicacao_etiquetas where publicacao_id = pub and grupo = k and valor <> all (public.resultados_lista_de(d, k));
      insert into public.resultados_publicacao_etiquetas (publicacao_id, grupo, valor) select pub, k, v from unnest(public.resultados_lista_de(d, k)) v on conflict do nothing;
    end if;
  end loop;
  -- Quem é afiliada aparece no filtro de afiliadas, mesmo sendo também profissional.
  insert into public.resultados_publicacao_etiquetas (publicacao_id, grupo, valor)
  select pub, 'origem', 'afiliada' from public.resultados_publicacoes where id = pub and vinculo in ('afiliada', 'afiliada_recebido') on conflict do nothing;
end $$;

-- p: id (vazio = nova), versao, dados, arquivos[{id,papel}], ator{nome,papel}
create or replace function public.resultados_adm_salvar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  q public.resultados_publicacoes;
  d jsonb := coalesce(nullif(p -> 'dados', 'null'::jsonb), '{}'::jsonb);
  arqs jsonb := coalesce(nullif(p -> 'arquivos', 'null'::jsonb), '[]'::jsonb);
  papel text := p -> 'ator' ->> 'papel';
  antes jsonb;
begin
  -- Só revisão confirma direitos, bloqueios e destaque.
  if papel = 'operador' then d := d - 'autorizacaoId' - 'bloqueios' - 'destaque' - 'prioridade' - 'parValidado'; end if;
  d := d #- '{autoria,alterar}' #- '{autoria,esconder}';
  if p ->> 'importando' is null and jsonb_typeof(d -> 'autoria') = 'object' then
    if papel <> 'operador' then d := jsonb_set(d, '{autoria,alterar}', 'true');
    elsif d -> 'autoria' ->> 'anonima' = 'true' then d := jsonb_set(d, '{autoria,esconder}', 'true');
    end if;
  end if;
  if coalesce(p ->> 'id', '') = '' then
    if exists (select 1 from jsonb_array_elements(coalesce(arqs, '[]'::jsonb)) x join public.resultados_arquivos f on f.id = (x ->> 'id')::bigint
               join public.resultados_retiradas t on t.checksum = f.checksum) then return jsonb_build_object('ok', false, 'erro', 'arquivo_retirado'); end if;
    insert into public.resultados_publicacoes (formato, chave_origem, criado_por, vinculo_antigo)
    select coalesce(d ->> 'formato', (select f.formato from public.resultados_arquivos f where f.id = (arqs -> 0 ->> 'id')::bigint)), nullif(p ->> 'chave', ''), coalesce(p -> 'ator' ->> 'nome', ''), nullif(p -> 'antigo', 'null'::jsonb)
    returning * into q;
    insert into public.resultados_publicacao_arquivos (publicacao_id, arquivo_id, papel, ordem)
    select q.id, (x ->> 'id')::bigint, coalesce(x ->> 'papel', 'principal'), n from jsonb_array_elements(arqs) with ordinality t(x, n) on conflict do nothing;
    perform public.resultados_aplica(q.id, d);
    perform public.resultados_registra(p -> 'ator', 'criar', q.id, '', d);
    return jsonb_build_object('ok', true, 'id', q.publico);
  end if;
  select * into q from public.resultados_publicacoes where publico = p ->> 'id' for update;
  if not found then return jsonb_build_object('ok', false, 'erro', 'nao_achei'); end if;
  if q.versao <> coalesce((p ->> 'versao')::int, -1) then return jsonb_build_object('ok', false, 'erro', 'conflito', 'versao', q.versao); end if;
  if q.situacao = 'retirado' and papel <> 'administrador' then return jsonb_build_object('ok', false, 'erro', 'retirada'); end if;
  if papel = 'operador' and q.situacao in ('aprovado', 'publicado') then
    update public.resultados_publicacoes set proposta = d, proposta_por = coalesce(p -> 'ator' ->> 'nome', ''), versao = versao + 1 where id = q.id;
    perform public.resultados_registra(p -> 'ator', 'propor_mudanca', q.id, '', d);
    return jsonb_build_object('ok', true, 'id', q.publico, 'proposta', true);
  end if;
  antes := public.resultados_adm_item(q);
  perform public.resultados_aplica(q.id, d);
  if coalesce((p ->> 'usouProposta')::boolean, false) then update public.resultados_publicacoes set proposta = null, proposta_por = '' where id = q.id; end if;
  perform public.resultados_registra(p -> 'ator', 'editar', q.id, '', jsonb_build_object('depois', d,
    'antes', (select coalesce(jsonb_object_agg(k, antes -> k), '{}'::jsonb) from jsonb_object_keys(d) k where antes ? k)));
  return jsonb_build_object('ok', true, 'id', q.publico);
end $$;

-- Ação em uma ou várias publicações. Cada uma responde por si; "simular" mostra o efeito sem gravar.
-- p: ids[], acao, motivo, dados, simular, ator
create or replace function public.resultados_adm_mudar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  acao text := p ->> 'acao';
  papel text := p -> 'ator' ->> 'papel';
  por text := btrim(coalesce(p ->> 'motivo', ''));
  simular boolean := coalesce((p ->> 'simular')::boolean, false);
  d jsonb := coalesce(p -> 'dados', '{}'::jsonb);
  q public.resultados_publicacoes;
  nao text;
  imp text[];
  saida jsonb := '[]'::jsonb;
  quem text;
  novo jsonb;
begin
  if acao not in ('enviar_revisao', 'aprovar', 'publicar', 'rejeitar', 'arquivar', 'retirar', 'restaurar', 'despublicar', 'descartar_proposta', 'editar', 'autorizar') then
    raise exception 'acao_desconhecida'; end if;
  if papel = 'operador' and acao not in ('enviar_revisao', 'editar') then raise exception 'sem_permissao'; end if;
  if acao in ('retirar', 'restaurar') and papel <> 'administrador' then raise exception 'sem_permissao'; end if;
  if acao in ('rejeitar', 'retirar', 'restaurar') and length(por) < 3 then raise exception 'falta_motivo'; end if;
  if papel = 'operador' then d := d - 'autorizacaoId' - 'bloqueios' - 'destaque' - 'prioridade' - 'parValidado'; end if;
  if acao = 'autorizar' and not exists (select 1 from public.resultados_autorizacoes where id = (d ->> 'autorizacaoId')::bigint) then raise exception 'autorizacao_inexistente'; end if;

  foreach quem in array public.resultados_lista_de(p, 'ids') loop
    nao := '';
    select * into q from public.resultados_publicacoes where publico = quem for update;
    if not found then
      saida := saida || jsonb_build_object('id', quem, 'ok', false, 'erros', jsonb_build_array('nao_achei')); continue;
    end if;
    imp := '{}';
    if acao in ('aprovar', 'publicar') then imp := public.resultados_impedimentos(q); end if;
    if acao = 'enviar_revisao' and q.situacao not in ('rascunho', 'rejeitado', 'arquivado') then nao := 'situacao';
    elsif acao = 'aprovar' and q.situacao <> 'em_revisao' then nao := 'situacao';
    elsif acao = 'publicar' and q.situacao <> 'aprovado' then nao := 'situacao';
    elsif acao = 'despublicar' and q.situacao <> 'publicado' then nao := 'situacao';
    elsif acao = 'rejeitar' and q.situacao not in ('em_revisao', 'aprovado') then nao := 'situacao';
    elsif acao = 'arquivar' and q.situacao in ('retirado', 'arquivado') then nao := 'situacao';
    elsif acao = 'restaurar' and q.situacao <> 'retirado' then nao := 'situacao';
    elsif acao = 'retirar' and q.situacao = 'retirado' then nao := 'situacao';
    elsif acao in ('editar', 'autorizar') and q.situacao = 'retirado' then nao := 'retirada';
    elsif acao = 'editar' and papel = 'operador' and q.situacao in ('aprovado', 'publicado') then nao := 'precisa_revisao';
    elsif acao = 'descartar_proposta' and q.proposta is null then nao := 'situacao'; end if;
    if nao <> '' then imp := array[nao] || imp; end if;
    if cardinality(imp) > 0 then
      saida := saida || jsonb_build_object('id', quem, 'ok', false, 'erros', to_jsonb(imp)); continue;
    end if;
    if not simular then
      if acao in ('editar', 'autorizar') then
        novo := d - 'confirmarProdutos';
        if coalesce((d ->> 'confirmarProdutos')::boolean, false) then
          novo := novo || jsonb_build_object('produtos', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'uso', uso, 'confirmado', true) order by ordem), '[]'::jsonb) from public.resultados_publicacao_produtos where publicacao_id = q.id));
        end if;
        -- Em lote, somar não apaga o que já estava lá.
        if d ? 'somarProdutos' then
          novo := (novo - 'somarProdutos') || jsonb_build_object('produtos', (select jsonb_agg(x) from (
            select jsonb_build_object('slug', s, 'uso', max(u), 'confirmado', bool_or(c)) x from (
              select slug s, uso u, confirmado c from public.resultados_publicacao_produtos where publicacao_id = q.id and slug not in (select y ->> 'slug' from jsonb_array_elements(d -> 'somarProdutos') y)
              union all select y ->> 'slug', coalesce(y ->> 'uso', 'usado'), coalesce((y ->> 'confirmado')::boolean, false) from jsonb_array_elements(d -> 'somarProdutos') y) t group by s) z));
        end if;
        if d ? 'somarEtiquetas' then
          novo := (novo - 'somarEtiquetas') || (select coalesce(jsonb_object_agg(g, vs), '{}'::jsonb) from (
            select g, jsonb_agg(distinct v) vs from (
              select key g, jsonb_array_elements_text(value) v from jsonb_each(d -> 'somarEtiquetas')
              union all select e.grupo, e.valor from public.resultados_publicacao_etiquetas e where e.publicacao_id = q.id and (d -> 'somarEtiquetas') ? e.grupo) t group by g) z);
        end if;
        novo := novo #- '{autoria,alterar}';
        if papel <> 'operador' and jsonb_typeof(novo -> 'autoria') = 'object' then novo := jsonb_set(novo, '{autoria,alterar}', 'true'); end if;
        perform public.resultados_aplica(q.id, novo);
      elsif acao = 'descartar_proposta' then
        update public.resultados_publicacoes set proposta = null, proposta_por = '', versao = versao + 1, atualizado_em = now() where id = q.id;
      else
        update public.resultados_publicacoes set
          situacao = case acao when 'enviar_revisao' then 'em_revisao' when 'aprovar' then 'aprovado' when 'publicar' then 'publicado' when 'despublicar' then 'aprovado'
            when 'rejeitar' then 'rejeitado' when 'arquivar' then 'arquivado' when 'retirar' then 'retirado' else 'em_revisao' end,
          motivo = por, publicado_em = case when acao = 'publicar' then coalesce(publicado_em, clock_timestamp()) else publicado_em end,
          retirado_em = case when acao = 'retirar' then now() when acao = 'restaurar' then null else retirado_em end,
          versao = versao + 1, atualizado_em = now() where id = q.id;
        if acao in ('retirar', 'arquivar', 'rejeitar', 'despublicar') then delete from public.resultados_destaques where publicacao_id = q.id; end if;
        if acao = 'retirar' then
          insert into public.resultados_retiradas (publicacao_id, chave_origem, checksum, origem_legada, motivo)
          select q.id, q.chave_origem, f.checksum, coalesce(f.origem_legada, ''), por
          from (select 1) u left join public.resultados_publicacao_arquivos pa on pa.publicacao_id = q.id left join public.resultados_arquivos f on f.id = pa.arquivo_id;
        elsif acao = 'restaurar' then delete from public.resultados_retiradas where publicacao_id = q.id; end if;
      end if;
      perform public.resultados_registra(p -> 'ator', acao, q.id, por, jsonb_build_object('de', q.situacao) || case when acao in ('editar', 'autorizar') then jsonb_build_object('dados', d) else '{}'::jsonb end);
    end if;
    saida := saida || jsonb_build_object('id', quem, 'ok', true, 'erros', '[]'::jsonb);
  end loop;
  return saida;
end $$;

create or replace function public.resultados_adm_destaques(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ids text[];
  fora jsonb;
begin
  if p ? 'posicoes' then
    if p -> 'ator' ->> 'papel' <> 'administrador' then raise exception 'sem_permissao'; end if;
    select array_agg(x order by n) into ids from jsonb_array_elements_text(p -> 'posicoes') with ordinality t(x, n);
    if cardinality(ids) > 6 or (select count(distinct x) from unnest(ids) x) <> coalesce(cardinality(ids), 0) then raise exception 'destaques_invalidos'; end if;
    select coalesce(jsonb_agg(x), '[]'::jsonb) into fora from unnest(ids) x
      where not exists (select 1 from public.resultados_aptas a where a.publico = x and a.permite_destaque);
    if fora <> '[]'::jsonb then return jsonb_build_object('ok', false, 'erro', 'destaque_inapto', 'ids', fora); end if;
    delete from public.resultados_destaques where true;
    insert into public.resultados_destaques (posicao, publicacao_id, por)
    select n, q.id, coalesce(p -> 'ator' ->> 'nome', '') from unnest(ids) with ordinality t(x, n) join public.resultados_publicacoes q on q.publico = x;
    perform public.resultados_registra(p -> 'ator', 'destaques', null, '', jsonb_build_object('posicoes', p -> 'posicoes'));
  end if;
  return jsonb_build_object('ok', true, 'escolhidos', (select coalesce(jsonb_agg(public.resultados_adm_item(q) order by d.posicao), '[]'::jsonb)
      from public.resultados_destaques d join public.resultados_publicacoes q on q.id = d.publicacao_id),
    -- Como a página inicial está agora: os escolhidos e o que entrou sozinho para completar.
    'inicio', (select coalesce(jsonb_agg(public.resultados_adm_item(q) order by i.n), '[]'::jsonb)
      from jsonb_array_elements(public.resultados_inicio('{}'::jsonb)) with ordinality i(x, n) join public.resultados_publicacoes q on q.publico = i.x ->> 'id'));
end $$;

create or replace function public.resultados_adm_autorizacoes(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a public.resultados_autorizacoes;
  d jsonb := p -> 'dados';
  papel text := p -> 'ator' ->> 'papel';
  n int := 0;
  quais jsonb;
begin
  if p ->> 'acao' = 'salvar' then
    if papel not in ('revisor', 'administrador') and coalesce(d ->> 'situacao', 'pendente') <> 'pendente' then raise exception 'sem_permissao'; end if;
    -- Válida só com data, responsável, pessoas e pelo menos um canal.
    if d ->> 'situacao' = 'valida' and (coalesce(d ->> 'obtidaEm', '') = '' or length(btrim(coalesce(d ->> 'responsavel', ''))) < 2
      or length(btrim(coalesce(d ->> 'pessoas', ''))) < 2 or public.resultados_lista_de(d, 'canais') = '{}') then return jsonb_build_object('ok', false, 'erro', 'autorizacao_incompleta'); end if;
    if coalesce(p ->> 'id', '') = '' then
      insert into public.resultados_autorizacoes (referencia, criado_por) values (btrim(d ->> 'referencia'), coalesce(p -> 'ator' ->> 'nome', ''))
      on conflict (lower(btrim(referencia))) do nothing returning * into a;
      if a.id is null then return jsonb_build_object('ok', false, 'erro', 'referencia_repetida'); end if;
    else
      select * into a from public.resultados_autorizacoes where id = (p ->> 'id')::bigint for update;
      if not found then return jsonb_build_object('ok', false, 'erro', 'nao_achei'); end if;
      if a.versao <> coalesce((p ->> 'versao')::int, -1) then return jsonb_build_object('ok', false, 'erro', 'conflito'); end if;
      if papel = 'operador' and a.situacao <> 'pendente' then raise exception 'sem_permissao'; end if;
      if a.situacao = 'revogada' then return jsonb_build_object('ok', false, 'erro', 'autorizacao_revogada'); end if;
    end if;
    update public.resultados_autorizacoes set referencia = btrim(d ->> 'referencia'), situacao = coalesce(d ->> 'situacao', 'pendente'), obtida_em = nullif(d ->> 'obtidaEm', '')::date,
      responsavel = coalesce(d ->> 'responsavel', ''), pessoas_retratadas = coalesce(d ->> 'pessoas', ''), canais = public.resultados_lista_de(d, 'canais'), validade = nullif(d ->> 'validade', '')::date,
      nome_autorizado = coalesce((d ->> 'nome')::boolean, false), restricoes = coalesce(d ->> 'restricoes', ''), direitos_revisados = coalesce((d ->> 'direitos')::boolean, false),
      versao = versao + 1, atualizado_em = now() where id = a.id;
    perform public.resultados_registra(p -> 'ator', 'autorizacao_salvar', null, '', jsonb_build_object('autorizacao', a.id, 'situacao', d ->> 'situacao', 'canais', d -> 'canais', 'validade', d ->> 'validade'));
    return jsonb_build_object('ok', true, 'id', a.id);
  elsif p ->> 'acao' = 'revogar' then
    if papel <> 'administrador' then raise exception 'sem_permissao'; end if;
    if length(btrim(coalesce(p ->> 'motivo', ''))) < 3 then raise exception 'falta_motivo'; end if;
    update public.resultados_autorizacoes set situacao = 'revogada', revogada_em = now(), versao = versao + 1, atualizado_em = now() where id = (p ->> 'id')::bigint returning * into a;
    if not found then return jsonb_build_object('ok', false, 'erro', 'nao_achei'); end if;
    select jsonb_agg(publico) into quais from public.resultados_publicacoes where autorizacao_id = a.id and situacao <> 'retirado';
    if quais is not null then perform public.resultados_adm_mudar(jsonb_build_object('ids', quais, 'acao', 'retirar', 'motivo', p ->> 'motivo', 'ator', p -> 'ator')); n := jsonb_array_length(quais); end if;
    perform public.resultados_registra(p -> 'ator', 'autorizacao_revogar', null, p ->> 'motivo', jsonb_build_object('autorizacao', a.id, 'publicacoes', n));
    return jsonb_build_object('ok', true, 'retiradas', n);
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'referencia', t.referencia, 'situacao', t.situacao, 'obtidaEm', t.obtida_em, 'responsavel', t.responsavel, 'pessoas', t.pessoas_retratadas,
      'canais', to_jsonb(t.canais), 'validade', t.validade, 'nome', t.nome_autorizado, 'restricoes', t.restricoes, 'direitos', t.direitos_revisados, 'versao', t.versao,
      'publicacoes', (select count(*) from public.resultados_publicacoes q where q.autorizacao_id = t.id)) order by t.id desc), '[]'::jsonb)
    from (select * from public.resultados_autorizacoes where case when p ? 'referencias' then lower(btrim(referencia)) = any (public.resultados_lista_de(p, 'referencias'))
      else coalesce(p ->> 'texto', '') = '' or position(public.resultados_normaliza(p ->> 'texto') in public.resultados_normaliza(referencia)) > 0 end
      order by id desc limit case when p ? 'referencias' then 5000 else 200 end) t);
end $$;

-- ---------------------------------------------------------------- arquivos e fila

-- p.acao: preparar{checksum,formato,nome,bytes,caminho} | terminar{id,...} | falhar{id,erro,estado} | ler{id}
create or replace function public.resultados_adm_arquivo(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  f public.resultados_arquivos;
  novo boolean := false;
begin
  if p ->> 'acao' = 'preparar' then
    if exists (select 1 from public.resultados_retiradas where checksum = p ->> 'checksum') then return jsonb_build_object('ok', false, 'erro', 'arquivo_retirado'); end if;
    insert into public.resultados_arquivos (checksum, formato, nome_original, bytes, caminho, origem_legada, criado_por)
    values (p ->> 'checksum', p ->> 'formato', coalesce(p ->> 'nome', ''), coalesce((p ->> 'bytes')::bigint, 0), coalesce(p ->> 'caminho', ''), coalesce(p ->> 'legado', ''), coalesce(p -> 'ator' ->> 'nome', ''))
    on conflict (checksum) do nothing returning * into f;
    novo := f.id is not null;
    if not novo then select * into f from public.resultados_arquivos where checksum = p ->> 'checksum'; end if;
  elsif p ->> 'acao' = 'terminar' then
    update public.resultados_arquivos set estado = 'pronto', erro = '', tipo_real = coalesce(p ->> 'tipo', tipo_real), largura = (p ->> 'largura')::int, altura = (p ->> 'altura')::int,
      duracao_ms = (p ->> 'duracao')::int, versoes = p -> 'versoes', atualizado_em = now() where id = (p ->> 'id')::bigint and estado <> 'recusado' returning * into f;
    update public.resultados_fila set estado = 'feita', travada_ate = null, erro = '', atualizado_em = now() where arquivo_id = f.id;
  elsif p ->> 'acao' = 'falhar' then
    update public.resultados_arquivos set estado = coalesce(p ->> 'estado', 'erro'), erro = left(coalesce(p ->> 'erro', ''), 300), tipo_real = coalesce(p ->> 'tipo', tipo_real), atualizado_em = now()
      where id = (p ->> 'id')::bigint and estado <> 'pronto' returning * into f;
    -- Falta converter: fica na fila do conversor, com o motivo à vista.
    if p ->> 'estado' = 'na_fila' then
      insert into public.resultados_fila (arquivo_id) values (f.id)
      on conflict (arquivo_id) do update set estado = 'pendente', tentativas = 0, proxima_em = now(), travada_ate = null, atualizado_em = now() where resultados_fila.estado <> 'andando';
    end if;
  elsif p ->> 'acao' = 'sinalizar' then
    -- A capa ou o vídeo sumiu da pasta: o painel mostra, sem tirar do ar por uma falha passageira.
    update public.resultados_arquivos set erro = 'arquivo_nao_carregou', atualizado_em = now() where id = (p ->> 'id')::bigint and estado = 'pronto' and erro = '' returning * into f;
  else select * into f from public.resultados_arquivos where id = (p ->> 'id')::bigint; end if;
  if f.id is null then return jsonb_build_object('ok', false, 'erro', 'nao_achei'); end if;
  return jsonb_build_object('ok', true, 'novo', novo, 'id', f.id, 'estado', f.estado, 'erro', f.erro, 'caminho', f.caminho, 'formato', f.formato, 'nome', f.nome_original, 'bytes', f.bytes, 'checksum', f.checksum,
    'versoes', f.versoes, 'publicacoes', (select coalesce(jsonb_agg(q.publico), '[]'::jsonb) from public.resultados_publicacao_arquivos pa join public.resultados_publicacoes q on q.id = pa.publicacao_id where pa.arquivo_id = f.id));
end $$;

create or replace function public.resultados_adm_arquivos(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'nome', f.nome_original, 'checksum', f.checksum, 'formato', f.formato, 'estado', f.estado, 'erro', f.erro, 'bytes', f.bytes, 'duracao', f.duracao_ms, 'em', f.criado_em,
    'usos', (select count(*) from public.resultados_publicacao_arquivos pa where pa.arquivo_id = f.id)) order by f.id desc), '[]'::jsonb)
  from (select * from public.resultados_arquivos a where case when p ? 'soltos' then not exists (select 1 from public.resultados_publicacao_arquivos pa where pa.arquivo_id = a.id)
      when p ? 'nomes' then lower(a.nome_original) = any (public.resultados_lista_de(p, 'nomes')) or a.checksum = any (public.resultados_lista_de(p, 'nomes'))
      else a.estado <> 'pronto' end order by a.id desc limit 500) f
$$;

-- Conversor (scripts/resultados/processar.mjs): pega um por vez, no máximo 5 tentativas, cada vez mais espaçadas.
create or replace function public.resultados_fila_pegar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t public.resultados_fila;
begin
  update public.resultados_fila set estado = 'pendente', travada_ate = null where estado = 'andando' and travada_ate < now();
  select * into t from public.resultados_fila where estado = 'pendente' and proxima_em <= now() order by id limit 1 for update skip locked;
  if not found then return null; end if;
  update public.resultados_fila set estado = 'andando', tentativas = tentativas + 1, travada_ate = now() + interval '20 minutes', atualizado_em = now() where id = t.id;
  update public.resultados_arquivos set estado = 'processando' where id = t.arquivo_id and estado <> 'pronto';
  return public.resultados_adm_arquivo(jsonb_build_object('acao', 'ler', 'id', t.arquivo_id)) || jsonb_build_object('tentativa', t.tentativas + 1);
end $$;
create or replace function public.resultados_fila_falhou(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t public.resultados_fila;
begin
  update public.resultados_fila set estado = case when tentativas >= 5 or coalesce((p ->> 'definitivo')::boolean, false) then 'falhou' else 'pendente' end,
    proxima_em = now() + (interval '1 minute' * power(4, tentativas)), travada_ate = null, erro = left(coalesce(p ->> 'erro', ''), 300), atualizado_em = now()
    where arquivo_id = (p ->> 'id')::bigint returning * into t;
  update public.resultados_arquivos set estado = case when t.estado = 'falhou' then 'erro' else 'na_fila' end, erro = left(coalesce(p ->> 'erro', ''), 300) where id = t.arquivo_id and estado <> 'pronto';
  return jsonb_build_object('estado', t.estado, 'tentativas', t.tentativas);
end $$;

-- ---------------------------------------------------------------- importação

-- p: origem, nome, linhas[{linha,chave,dados,arquivos[{id,papel}],autorizacao,pendencias[],erro}], simular, ator
-- Cada linha termina em exatamente um lugar: importada, vinculada (já existia), pendente (entrou, falta algo) ou erro.
create or replace function public.resultados_adm_importar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  simular boolean := coalesce((p ->> 'simular')::boolean, true);
  imp bigint;
  l jsonb;
  q public.resultados_publicacoes;
  r jsonb;
  res text;
  mot text;
  aut bigint;
  saida jsonb := '[]'::jsonb;
  vistas text[] := '{}';
begin
  if not simular then
    insert into public.resultados_importacoes (origem, nome, por) values (p ->> 'origem', coalesce(p ->> 'nome', ''), coalesce(p -> 'ator' ->> 'nome', '')) returning id into imp;
  end if;
  for l in select * from jsonb_array_elements(p -> 'linhas') loop
    res := 'importada'; mot := ''; q := null; aut := null;
    if coalesce(l ->> 'erro', '') <> '' then res := 'erro'; mot := l ->> 'erro';
    elsif l ->> 'chave' = any (vistas) then res := 'erro'; mot := 'chave_repetida_na_planilha';
    elsif exists (select 1 from public.resultados_retiradas t where t.chave_origem = l ->> 'chave' or t.checksum in (
        select f.checksum from public.resultados_arquivos f, jsonb_array_elements(coalesce(nullif(l -> 'arquivos', 'null'::jsonb), '[]'::jsonb)) x where f.id = (x ->> 'id')::bigint)) then res := 'erro'; mot := 'retirada_nao_volta';
    else
      select * into q from public.resultados_publicacoes where chave_origem = l ->> 'chave';
      select t.id into aut from public.resultados_autorizacoes t where lower(btrim(t.referencia)) = lower(btrim(coalesce(l ->> 'autorizacao', '')));
      mot := array_to_string(public.resultados_lista_de(l, 'pendencias'), ',');
      -- Quem liga a autorização é quem revisa: a planilha do operador só avisa que ela citou uma, na primeira vez e nas repetidas.
      if p -> 'ator' ->> 'papel' = 'operador' and aut is not null then
        if q.autorizacao_id is distinct from aut then mot := concat_ws(',', nullif(mot, ''), 'autorizacao_a_ligar'); end if;
        aut := null;
      end if;
      if q.id is not null then
        res := 'vinculada';
        -- A planilha voltou corrigida: completa o que faltava, sem passar por cima do que a equipe já editou no painel.
        if p ->> 'origem' = 'planilha' and q.situacao in ('rascunho', 'em_revisao') and q.motivo <> '' and q.motivo <> mot then
          if not simular then
            insert into public.resultados_publicacao_arquivos (publicacao_id, arquivo_id, papel, ordem)
            select q.id, (x ->> 'id')::bigint, coalesce(x ->> 'papel', 'principal'), n from jsonb_array_elements(coalesce(nullif(l -> 'arquivos', 'null'::jsonb), '[]'::jsonb)) with ordinality t(x, n) on conflict do nothing;
            if not exists (select 1 from public.resultados_auditoria h where h.publicacao_id = q.id and h.acao in ('editar', 'propor_mudanca', 'autorizar')) then
              perform public.resultados_aplica(q.id, (case when p -> 'ator' ->> 'papel' = 'operador'
                then coalesce(nullif(l -> 'dados', 'null'::jsonb), '{}'::jsonb) - 'autorizacaoId' - 'bloqueios' - 'destaque' - 'prioridade' - 'parValidado'
                else coalesce(nullif(l -> 'dados', 'null'::jsonb), '{}'::jsonb) end) #- '{autoria,alterar}' #- '{autoria,esconder}');
            end if;
            update public.resultados_publicacoes set motivo = mot, autorizacao_id = coalesce(autorizacao_id, aut),
              formato = coalesce((select f.formato from public.resultados_publicacao_arquivos pa join public.resultados_arquivos f on f.id = pa.arquivo_id where pa.publicacao_id = q.id and pa.papel <> 'extra' order by pa.ordem limit 1), formato), versao = versao + 1, atualizado_em = now() where id = q.id;
            perform public.resultados_registra(p -> 'ator', 'completar', q.id, mot, '{}'::jsonb);
          end if;
          mot := 'completada';
        else mot := 'ja_existia'; end if;
      else
        if mot <> '' then res := 'pendente'; end if;
        if not simular then
          begin
            r := public.resultados_adm_salvar(jsonb_build_object('chave', l ->> 'chave', 'arquivos', l -> 'arquivos', 'antigo', l -> 'antigo', 'dados', l -> 'dados', 'ator', p -> 'ator', 'importando', true));
            select * into q from public.resultados_publicacoes where publico = r ->> 'id';
            update public.resultados_publicacoes set situacao = 'em_revisao', autorizacao_id = aut, motivo = mot where id = q.id;
          exception when others then res := 'erro'; mot := 'nao_gravou'; q := null;
          end;
        end if;
      end if;
    end if;
    vistas := vistas || coalesce(l ->> 'chave', '');
    if not simular then
      insert into public.resultados_importacao_linhas (importacao_id, linha, chave, resultado, motivo, publicacao_id) values (imp, (l ->> 'linha')::int, coalesce(l ->> 'chave', ''), res, mot, q.id);
    end if;
    saida := saida || jsonb_build_object('linha', (l ->> 'linha')::int, 'chave', l ->> 'chave', 'resultado', res, 'motivo', mot, 'id', q.publico);
  end loop;
  r := (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (select x ->> 'resultado' k, count(*) n from jsonb_array_elements(saida) x group by 1) t);
  if not simular then
    update public.resultados_importacoes set resumo = r where id = imp;
    perform public.resultados_registra(p -> 'ator', 'importar', null, coalesce(p ->> 'nome', ''), r || jsonb_build_object('importacao', imp));
  end if;
  return jsonb_build_object('importacao', imp, 'resumo', r, 'linhas', saida);
end $$;

create or replace function public.resultados_adm_importacoes(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when p ? 'id' then (select coalesce(jsonb_agg(jsonb_build_object('linha', l.linha, 'chave', l.chave, 'resultado', l.resultado, 'motivo', l.motivo, 'id', q.publico) order by l.linha), '[]'::jsonb)
      from public.resultados_importacao_linhas l left join public.resultados_publicacoes q on q.id = l.publicacao_id where l.importacao_id = (p ->> 'id')::bigint)
    else (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'origem', i.origem, 'nome', i.nome, 'resumo', i.resumo, 'por', i.por, 'em', i.em) order by i.id desc), '[]'::jsonb)
      from (select * from public.resultados_importacoes order by id desc limit 50) i) end
$$;

-- ---------------------------------------------------------------- equipe

create or replace function public.resultados_equipe_acao(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  e public.resultados_equipe;
begin
  if p ->> 'acao' = 'entrar' then
    update public.resultados_equipe set ultimo_acesso = now() where codigo_hash = p ->> 'hash' and ativo returning * into e;
  elsif p ->> 'acao' = 'conferir' then
    select * into e from public.resultados_equipe where id = (p ->> 'id')::bigint and ativo and geracao = (p ->> 'geracao')::int;
  elsif p ->> 'acao' in ('criar', 'trocar_codigo', 'mudar') then
    if p -> 'ator' ->> 'papel' <> 'administrador' then raise exception 'sem_permissao'; end if;
    if p ->> 'acao' = 'criar' then
      insert into public.resultados_equipe (nome, papel, codigo_hash) values (btrim(p ->> 'nome'), p ->> 'papel', p ->> 'hash') on conflict (nome) do nothing returning * into e;
      if e.id is null then return jsonb_build_object('ok', false, 'erro', 'nome_repetido'); end if;
    elsif p ->> 'acao' = 'trocar_codigo' then
      update public.resultados_equipe set codigo_hash = p ->> 'hash', geracao = geracao + 1, ativo = true where id = (p ->> 'id')::bigint returning * into e;
    else
      update public.resultados_equipe set papel = coalesce(p ->> 'papel', papel), ativo = coalesce((p ->> 'ativo')::boolean, ativo), geracao = geracao + 1 where id = (p ->> 'id')::bigint returning * into e;
    end if;
    perform public.resultados_registra(p -> 'ator', 'equipe_' || (p ->> 'acao'), null, '', jsonb_build_object('pessoa', e.id, 'papel', e.papel, 'ativo', e.ativo));
  else
    return (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'nome', t.nome, 'papel', t.papel, 'ativo', t.ativo, 'ultimo', t.ultimo_acesso) order by t.nome), '[]'::jsonb) from public.resultados_equipe t);
  end if;
  if e.id is null then return jsonb_build_object('ok', false, 'erro', 'nao_achei'); end if;
  return jsonb_build_object('ok', true, 'id', e.id, 'nome', e.nome, 'papel', e.papel, 'geracao', e.geracao);
end $$;

-- ---------------------------------------------------------------- acesso: só o servidor do site

do $$
declare
  t text;
begin
  for t in select c.relname from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'resultados\_%' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  revoke all on public.resultados_aptas from anon, authenticated;
  grant select on public.resultados_aptas to service_role;
  for t in select p.oid::regprocedure::text from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'resultados\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', t);
    execute format('grant execute on function %s to service_role', t);
  end loop;
  -- Pasta de mídia privada: ninguém abre pelo endereço, só o servidor do site.
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('resultados', 'resultados', false) on conflict (id) do update set public = false;
    -- Trava de tamanho na própria pasta: vale mesmo para quem pular a tela do painel.
    if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'buckets' and column_name = 'file_size_limit') then
      update storage.buckets set file_size_limit = 52428800 where id = 'resultados';
    end if;
  end if;
end $$;
