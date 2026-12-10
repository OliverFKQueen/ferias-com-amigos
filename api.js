// Data access. Real backend: Supabase RPC functions from supabase/schema.sql.
// Demo backend (?demo in the URL, or config still holds placeholders): localStorage, single browser only.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { normaliseCountry, DEFAULT_COUNTRY } from './holidays.js';

const DEMO_KEY = 'ferias.demo.v2';                                          // v2: seeded names + passwords
export const BASE_NAMES = ['Afonso', 'Bia', 'Shadow', 'Saruga', 'VK', 'Aara', 'Lucas', 'Marta', 'Daniel', 'Fabio', 'Marcelo'];

let backend = null;


export function isDemo()
{
    const params = new URLSearchParams(location.search);
    return params.has('demo') || SUPABASE_URL.includes('O-TEU-PROJETO');
}


async function getBackend()
{
    if (backend)
    {
        return backend;
    }
    if (isDemo())
    {
        backend = demoBackend();
        return backend;
    }
    // Loaded lazily so demo mode works offline.
    const module = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    const client = module.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
    backend = supabaseBackend(client);
    return backend;
}


function supabaseBackend(client)
{
    return async function call(fn, args)
    {
        const { data, error } = await client.rpc(fn, args);
        if (error)
        {
            throw new Error(translateError(error.message || ''));
        }
        return data;
    };
}


function translateError(message)
{
    if (message.includes('grupo_invalido'))
    {
        return 'Grupo não encontrado. Confirma o link.';
    }
    if (message.includes('senha_invalida'))
    {
        return 'Password errada. Entra de novo.';
    }
    if (message.includes('duplicate key'))
    {
        return 'Já existe alguém com esse nome.';
    }
    if (message.includes('demasiados_dias'))
    {
        return 'Seleção demasiado grande.';
    }
    if (message.includes('pessoa_invalida'))
    {
        return 'Essa pessoa já não está no grupo.';
    }
    if (message.includes('pessoas_pais_check'))
    {
        return 'País desconhecido.';
    }
    // The site was updated before supabase/schema.sql was run again.
    if (message.includes('definir_pais'))
    {
        return 'O servidor ainda não aceita países. Corre de novo o supabase/schema.sql no Supabase.';
    }
    return message || 'Erro desconhecido.';
}


// Same normalisation as _hash_senha in SQL (without the hash: demo data never leaves the browser).
function normalisePassword(password)
{
    return (password || '').trim().toLowerCase();
}


// Mirrors the SQL functions' behaviour closely enough to exercise the UI.
function demoBackend()
{
    function load()
    {
        const raw = localStorage.getItem(DEMO_KEY);
        if (raw)
        {
            return JSON.parse(raw);
        }
        const pessoas = [];
        for (const name of BASE_NAMES)
        {
            pessoas.push({ id: crypto.randomUUID(), nome: name, senha: normalisePassword(name) });
        }
        pessoas.sort((a, b) => a.nome.toLowerCase().localeCompare(b.nome.toLowerCase()));
        // Saved right away: ids are random, so an unsaved seed would change between calls.
        const seeded = { nome: 'Grupo demo', pessoas: pessoas, dias: [] };
        save(seeded);
        return seeded;
    }

    function save(state)
    {
        localStorage.setItem(DEMO_KEY, JSON.stringify(state));
    }

    function authenticate(state, personId, password)
    {
        for (const p of state.pessoas)
        {
            if (p.id === personId && p.senha === normalisePassword(password))
            {
                return;
            }
        }
        throw new Error(translateError('senha_invalida'));
    }

    return async function call(fn, args)
    {
        const state = load();
        switch (fn)
        {
            case 'obter_grupo':
            {
                const pessoas = [];
                for (const p of state.pessoas)
                {
                    pessoas.push({ id: p.id, nome: p.nome, pais: p.pais || DEFAULT_COUNTRY });
                }
                return { nome: state.nome, pessoas: pessoas, dias: state.dias };
            }
            case 'entrar':
            {
                try
                {
                    authenticate(state, args.p_pessoa_id, args.p_senha);
                    return true;
                }
                catch (error)
                {
                    return false;
                }
            }
            case 'adicionar_pessoa':
            {
                const name = args.p_nome.trim();
                for (const p of state.pessoas)
                {
                    if (p.nome === name)
                    {
                        throw new Error(translateError('duplicate key'));
                    }
                }
                const id = crypto.randomUUID();
                state.pessoas.push({ id: id, nome: name, senha: normalisePassword(name) });
                state.pessoas.sort((a, b) => a.nome.toLowerCase().localeCompare(b.nome.toLowerCase()));
                save(state);
                return id;
            }
            case 'remover_pessoa':
            {
                authenticate(state, args.p_pessoa_id, args.p_senha);
                state.pessoas = state.pessoas.filter((p) => p.id !== args.p_pessoa_id);
                state.dias = state.dias.filter((d) => d.pessoa_id !== args.p_pessoa_id);
                save(state);
                return null;
            }
            case 'definir_pais':
            {
                authenticate(state, args.p_pessoa_id, args.p_senha);
                if (normaliseCountry(args.p_pais) !== args.p_pais)
                {
                    throw new Error(translateError('pessoas_pais_check'));
                }
                const target = state.pessoas.find((p) => p.id === args.p_alvo_id);
                if (!target)
                {
                    throw new Error(translateError('pessoa_invalida'));
                }
                target.pais = args.p_pais;
                save(state);
                return null;
            }
            case 'definir_dias':
            {
                authenticate(state, args.p_pessoa_id, args.p_senha);
                const dates = new Set(args.p_datas);
                state.dias = state.dias.filter((d) => !(d.pessoa_id === args.p_pessoa_id && dates.has(d.data)));
                if (args.p_estado !== null)
                {
                    for (const date of dates)
                    {
                        state.dias.push({ pessoa_id: args.p_pessoa_id, data: date, estado: args.p_estado });
                    }
                }
                save(state);
                return null;
            }
            default:
            {
                throw new Error('Função desconhecida: ' + fn);
            }
        }
    };
}


async function call(fn, args)
{
    const run = await getBackend();
    return run(fn, args);
}


export function getGroup(code)
{
    return call('obter_grupo', { p_codigo: code });
}


export function login(code, personId, password)
{
    return call('entrar', { p_codigo: code, p_pessoa_id: personId, p_senha: password });
}


export function addPerson(code, name)
{
    return call('adicionar_pessoa', { p_codigo: code, p_nome: name });
}


export function removePerson(code, personId, password)
{
    return call('remover_pessoa', { p_codigo: code, p_pessoa_id: personId, p_senha: password });
}


// estado null clears the dates back to unknown.
export function setDays(code, personId, password, dates, estado)
{
    return call('definir_dias', { p_codigo: code, p_pessoa_id: personId, p_senha: password, p_datas: dates, p_estado: estado });
}


// Any logged-in member may change anyone's country; the caller authenticates, not the person changed.
export function setCountry(code, personId, password, targetId, country)
{
    return call('definir_pais', { p_codigo: code, p_pessoa_id: personId, p_senha: password, p_alvo_id: targetId, p_pais: country });
}
