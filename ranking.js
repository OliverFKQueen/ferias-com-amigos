// Pure availability and window-ranking logic. No DOM, no network: runs in the browser and in node:test.

export const SCORE_MARCADO = 1.0;
export const SCORE_POSSO = 0.8;
export const SCORE_UNKNOWN = 0.3;
export const SCORE_NAO = 0;

const DAY_MS = 86400000;


// Dates are ISO strings (YYYY-MM-DD) handled in UTC so DST changes never shift a day.
function parseIso(iso)
{
    const parts = iso.split('-');
    return Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}


function formatUtc(ms)
{
    const d = new Date(ms);
    const month = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return d.getUTCFullYear() + '-' + month + '-' + day;
}


export function addDays(iso, count)
{
    return formatUtc(parseIso(iso) + count * DAY_MS);
}


export function weekday(iso)
{
    return new Date(parseIso(iso)).getUTCDay();
}


export function toIso(localDate)
{
    const month = String(localDate.getMonth() + 1).padStart(2, '0');
    const day = String(localDate.getDate()).padStart(2, '0');
    return localDate.getFullYear() + '-' + month + '-' + day;
}


function scoreFor(estado)
{
    switch (estado)
    {
        case 'marcado':
        {
            return SCORE_MARCADO;
        }
        case 'posso':
        {
            return SCORE_POSSO;
        }
        case 'nao':
        {
            return SCORE_NAO;
        }
        default:
        {
            return SCORE_UNKNOWN;
        }
    }
}


// Map "personId|date" -> estado.
export function indexDays(days)
{
    const index = new Map();
    for (const d of days)
    {
        index.set(d.pessoa_id + '|' + d.data, d.estado);
    }
    return index;
}


/**
 * Per-day summary: Map date -> { marcado, posso, nao, unknown (arrays of people), availableCount }.
 * Only dates that have at least one entry are present; callers treat a missing date as all unknown.
 */
export function dayAvailability(people, days)
{
    const index = indexDays(days);
    const dates = new Set();
    for (const d of days)
    {
        dates.add(d.data);
    }

    const result = new Map();
    for (const date of dates)
    {
        const info = { marcado: [], posso: [], nao: [], unknown: [], availableCount: 0 };
        for (const person of people)
        {
            const estado = index.get(person.id + '|' + date);
            if (estado === undefined)
            {
                info.unknown.push(person);
                continue;
            }
            info[estado].push(person);
        }
        info.availableCount = people.length - info.nao.length;
        result.set(date, info);
    }
    return result;
}


function evaluateWindow(people, index, start, length)
{
    let score = 0;
    let unknownCount = 0;
    const missing = [];                                         // people with at least one "nao" day
    const pending = [];                                         // no "nao", but some days unanswered

    for (const person of people)
    {
        const blockedDays = [];
        let personUnknown = 0;
        for (let i = 0; i < length; i++)
        {
            const date = addDays(start, i);
            const estado = index.get(person.id + '|' + date);
            if (estado === undefined)
            {
                personUnknown++;
            }
            if (estado === 'nao')
            {
                blockedDays.push(date);
            }
            score += scoreFor(estado);
        }
        unknownCount += personUnknown;

        if (blockedDays.length > 0)
        {
            missing.push({ id: person.id, nome: person.nome, days: blockedDays });
            continue;
        }
        if (personUnknown > 0)
        {
            pending.push({ id: person.id, nome: person.nome, unknownDays: personUnknown });
        }
    }

    return {
        start: start,
        end: addDays(start, length - 1),
        confirmedCount: people.length - missing.length - pending.length,
        availableCount: people.length - missing.length,
        score: score,
        unknownCount: unknownCount,
        missing: missing,
        pending: pending
    };
}


/**
 * Ranks every window of `length` consecutive days inside [from, to].
 * Order: most people confirmed on every day, then most without any "nao" day, then highest score, then earliest start.
 * options: { from, to, length, startWeekday (0=Sunday..6, optional), distinct (no overlaps, optional), limit (optional) }
 */
export function rankWindows(people, days, options)
{
    const index = indexDays(days);
    const length = options.length;
    const lastStart = addDays(options.to, -(length - 1));
    const windows = [];

    let start = options.from;
    while (start <= lastStart)
    {
        const wantedWeekday = options.startWeekday;
        if (wantedWeekday === undefined || wantedWeekday === null || weekday(start) === wantedWeekday)
        {
            windows.push(evaluateWindow(people, index, start, length));
        }
        start = addDays(start, 1);
    }

    windows.sort(compareWindows);

    let ranked = windows;
    if (options.distinct)
    {
        ranked = dropOverlapping(windows);
    }
    if (options.limit)
    {
        return ranked.slice(0, options.limit);
    }
    return ranked;
}


// Greedy: walk the sorted list and keep a window only if it does not overlap any already kept.
function dropOverlapping(sorted)
{
    const kept = [];
    for (const candidate of sorted)
    {
        let overlaps = false;
        for (const k of kept)
        {
            if (candidate.start <= k.end && k.start <= candidate.end)
            {
                overlaps = true;
                break;
            }
        }
        if (!overlaps)
        {
            kept.push(candidate);
        }
    }
    return kept;
}


// Confirmed first: a window where nobody answered must not beat one where people actually said yes.
function compareWindows(a, b)
{
    if (a.confirmedCount !== b.confirmedCount)
    {
        return b.confirmedCount - a.confirmedCount;
    }
    if (a.availableCount !== b.availableCount)
    {
        return b.availableCount - a.availableCount;
    }
    if (Math.abs(a.score - b.score) > 1e-9)
    {
        return b.score - a.score;
    }
    if (a.start < b.start)
    {
        return -1;
    }
    if (a.start > b.start)
    {
        return 1;
    }
    return 0;
}
