-- Ferias com amigos: esquema Supabase
-- Correr no SQL Editor do projeto Supabase. Pode ser corrido de novo sem perder dados.

create table if not exists grupos
(
    id      uuid primary key default gen_random_uuid(),
    codigo  text not null unique default replace(gen_random_uuid()::text, '-', ''),
    nome    text not null
);

create table if not exists pessoas
(
    id          uuid primary key default gen_random_uuid(),
    grupo_id    uuid not null references grupos(id) on delete cascade,
    nome        text not null check (length(trim(nome)) between 1 and 40),
    senha_hash  text,
    unique (grupo_id, nome)
);

alter table pessoas add column if not exists senha_hash text;

-- Pais cujos feriados a empresa da pessoa segue. Manter em sincronia com COUNTRIES em holidays.js.
alter table pessoas add column if not exists pais text not null default 'PT';
alter table pessoas drop constraint if exists pessoas_pais_check;
alter table pessoas add constraint pessoas_pais_check check (pais in ('PT', 'GB-ENG'));

create table if not exists dias
(
    pessoa_id  uuid not null references pessoas(id) on delete cascade,
    data       date not null,
    estado     text not null check (estado in ('marcado', 'posso', 'nao')),
    primary key (pessoa_id, data)
);

-- RLS ativo e sem politicas: a chave publica nao acede diretamente as tabelas.
-- Todo o acesso passa pelas funcoes security definer abaixo, que exigem o codigo do grupo
-- e, para alterar dados de uma pessoa, a password dessa pessoa.
alter table grupos  enable row level security;
alter table pessoas enable row level security;
alter table dias    enable row level security;

-- Assinaturas antigas (antes das passwords), para nao ficarem expostas como overloads.
drop function if exists remover_pessoa(text, uuid);
drop function if exists definir_dias(text, uuid, date[], text);


-- Password normalizada (minusculas, sem espacos nas pontas) para "Daniel", "daniel " e "DANIEL" serem iguais.
create or replace function _hash_senha(p_senha text)
returns text
language sql
immutable
as $$
    select encode(sha256(convert_to(lower(trim(coalesce(p_senha, ''))), 'UTF8')), 'hex');
$$;


create or replace function _grupo_id(p_codigo text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
    select id from grupos where codigo = p_codigo;
$$;


-- Garante grupo valido e password certa; devolve o id do grupo.
create or replace function _autenticar(p_codigo text, p_pessoa_id uuid, p_senha text)
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
    v_grupo uuid := _grupo_id(p_codigo);
begin
    if v_grupo is null then
        raise exception 'grupo_invalido';
    end if;

    if not exists (
        select 1 from pessoas
        where id = p_pessoa_id and grupo_id = v_grupo and senha_hash = _hash_senha(p_senha)
    ) then
        raise exception 'senha_invalida';
    end if;

    return v_grupo;
end;
$$;


create or replace function obter_grupo(p_codigo text)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
    v_grupo grupos%rowtype;
begin
    select * into v_grupo from grupos where codigo = p_codigo;
    if not found then
        raise exception 'grupo_invalido';
    end if;

    return json_build_object(
        'nome', v_grupo.nome,
        'pessoas', coalesce((
            select json_agg(json_build_object('id', p.id, 'nome', p.nome, 'pais', p.pais) order by lower(p.nome))
            from pessoas p
            where p.grupo_id = v_grupo.id
        ), '[]'::json),
        'dias', coalesce((
            select json_agg(json_build_object('pessoa_id', d.pessoa_id, 'data', d.data, 'estado', d.estado))
            from dias d
            join pessoas p on p.id = d.pessoa_id
            where p.grupo_id = v_grupo.id
        ), '[]'::json)
    );
end;
$$;


-- Devolve true se a password estiver certa (o erro senha_invalida e convertido em false).
create or replace function entrar(p_codigo text, p_pessoa_id uuid, p_senha text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
    perform _autenticar(p_codigo, p_pessoa_id, p_senha);
    return true;
exception
    when raise_exception then
        if sqlerrm = 'senha_invalida' then
            return false;
        end if;
        raise;
end;
$$;


-- A password inicial de quem se adiciona e o proprio nome.
create or replace function adicionar_pessoa(p_codigo text, p_nome text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
    v_grupo uuid := _grupo_id(p_codigo);
    v_id uuid;
begin
    if v_grupo is null then
        raise exception 'grupo_invalido';
    end if;

    insert into pessoas (grupo_id, nome, senha_hash)
    values (v_grupo, trim(p_nome), _hash_senha(p_nome))
    returning id into v_id;

    return v_id;
end;
$$;


create or replace function remover_pessoa(p_codigo text, p_pessoa_id uuid, p_senha text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_grupo uuid := _autenticar(p_codigo, p_pessoa_id, p_senha);
begin
    delete from pessoas where id = p_pessoa_id and grupo_id = v_grupo;
end;
$$;


-- p_estado null apaga os dias (volta a "desconhecido").
create or replace function definir_dias(p_codigo text, p_pessoa_id uuid, p_senha text, p_datas date[], p_estado text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    perform _autenticar(p_codigo, p_pessoa_id, p_senha);

    if coalesce(array_length(p_datas, 1), 0) > 400 then
        raise exception 'demasiados_dias';
    end if;

    if p_estado is null then
        delete from dias where pessoa_id = p_pessoa_id and data = any(p_datas);
        return;
    end if;

    insert into dias (pessoa_id, data, estado)
    select p_pessoa_id, d, p_estado
    from unnest(p_datas) as d
    on conflict (pessoa_id, data) do update set estado = excluded.estado;
end;
$$;


-- Qualquer pessoa com sessao iniciada pode mudar o pais de outra do mesmo grupo (decisao do grupo:
-- o risco e baixo e evita ter um administrador). Autentica quem faz o pedido, nao a pessoa alterada.
create or replace function definir_pais(p_codigo text, p_pessoa_id uuid, p_senha text, p_alvo_id uuid, p_pais text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_grupo uuid := _autenticar(p_codigo, p_pessoa_id, p_senha);
begin
    update pessoas set pais = p_pais where id = p_alvo_id and grupo_id = v_grupo;
    if not found then
        raise exception 'pessoa_invalida';
    end if;
end;
$$;


-- Apenas as funcoes publicas ficam expostas a chave anonima.
revoke all on function _hash_senha(text) from public, anon, authenticated;
revoke all on function _grupo_id(text) from public, anon, authenticated;
revoke all on function _autenticar(text, uuid, text) from public, anon, authenticated;
revoke all on function obter_grupo(text) from public;
revoke all on function entrar(text, uuid, text) from public;
revoke all on function adicionar_pessoa(text, text) from public;
revoke all on function remover_pessoa(text, uuid, text) from public;
revoke all on function definir_dias(text, uuid, text, date[], text) from public;
revoke all on function definir_pais(text, uuid, text, uuid, text) from public;
grant execute on function obter_grupo(text) to anon, authenticated;
grant execute on function entrar(text, uuid, text) to anon, authenticated;
grant execute on function adicionar_pessoa(text, text) to anon, authenticated;
grant execute on function remover_pessoa(text, uuid, text) to anon, authenticated;
grant execute on function definir_dias(text, uuid, text, date[], text) to anon, authenticated;
grant execute on function definir_pais(text, uuid, text, uuid, text) to anon, authenticated;


-- Grupo inicial. Depois de correr, ver o codigo com: select nome, codigo from grupos;
insert into grupos (nome)
select 'Amigos'
where not exists (select 1 from grupos);

-- Pessoas de base. A password de cada uma e o proprio nome.
insert into pessoas (grupo_id, nome, senha_hash)
select g.id, n.nome, _hash_senha(n.nome)
from (select id from grupos order by nome limit 1) g
cross join unnest(array['Afonso', 'Bia', 'Shadow', 'Saruga', 'VK', 'Aara', 'Lucas', 'Marta', 'Daniel', 'Fabio', 'Marcelo']) as n(nome)
on conflict (grupo_id, nome) do nothing;

-- Quem foi criado antes de existirem passwords fica com password = nome.
update pessoas set senha_hash = _hash_senha(nome) where senha_hash is null;
