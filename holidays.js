// Public holidays per country. Each person picks the country whose holidays their employer follows.
// Portugal: national holidays (Código do Trabalho, art. 234.º) plus Carnaval, which is optional (art. 235.º).
// England: bank holidays for England and Wales, as published on gov.uk/bank-holidays.
// Pure module: runs in the browser and in node:test.
import { addDays, weekday } from './ranking.js';

// The code is what the database stores in pessoas.pais; keep it in sync with the check in schema.sql.
export const COUNTRIES =
[
    { code: 'PT', name: 'Portugal' },
    { code: 'GB-ENG', name: 'Inglaterra' }
];

export const DEFAULT_COUNTRY = 'PT';

const FIXED =
[
    ['01-01', 'Ano Novo'],
    ['04-25', 'Dia da Liberdade'],
    ['05-01', 'Dia do Trabalhador'],
    ['06-10', 'Dia de Portugal'],
    ['08-15', 'Assunção de Nossa Senhora'],
    ['10-05', 'Implantação da República'],
    ['11-01', 'Dia de Todos os Santos'],
    ['12-01', 'Restauração da Independência'],
    ['12-08', 'Imaculada Conceição'],
    ['12-25', 'Natal']
];


/**
 * Gregorian Easter Sunday (anonymous Gregorian algorithm, a.k.a. Meeus/Jones/Butcher).
 */
export function easterSunday(year)
{
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
}


/**
 * Map ISO date -> { name, optional } for one year.
 */
export function portugueseHolidays(year)
{
    const holidays = new Map();
    for (const [monthDay, name] of FIXED)
    {
        holidays.set(year + '-' + monthDay, { name: name, optional: false });
    }

    const easter = easterSunday(year);
    holidays.set(addDays(easter, -47), { name: 'Carnaval', optional: true });
    holidays.set(addDays(easter, -2), { name: 'Sexta-feira Santa', optional: false });
    holidays.set(easter, { name: 'Páscoa', optional: false });
    holidays.set(addDays(easter, 60), { name: 'Corpo de Deus', optional: false });
    return holidays;
}


function nextWeekday(iso)
{
    let date = iso;
    while (weekday(date) === 0 || weekday(date) === 6)
    {
        date = addDays(date, 1);
    }
    return date;
}


// First (nth = 1) or last (nth = -1) Monday of a month; month is 1-based.
function monday(year, month, nth)
{
    if (nth > 0)
    {
        const first = year + '-' + String(month).padStart(2, '0') + '-01';
        return addDays(first, (8 - weekday(first)) % 7);
    }
    const nextMonth = month === 12 ? (year + 1) + '-01-01' : year + '-' + String(month + 1).padStart(2, '0') + '-01';
    const last = addDays(nextMonth, -1);
    return addDays(last, -((weekday(last) + 6) % 7));
}


/**
 * Map ISO date -> { name, optional } of the England and Wales bank holidays for one year.
 * One-off holidays (jubilees, coronations, state funerals) are announced case by case and cannot be computed.
 */
export function englishHolidays(year)
{
    const holidays = new Map();
    const add = (date, name) => holidays.set(date, { name: name, optional: false });

    const newYear = year + '-01-01';
    add(nextWeekday(newYear), newYear === nextWeekday(newYear) ? 'Ano Novo' : 'Ano Novo (dia de compensação)');

    const easter = easterSunday(year);
    add(addDays(easter, -2), 'Sexta-feira Santa');
    add(addDays(easter, 1), 'Segunda-feira de Páscoa');
    add(monday(year, 5, 1), 'Feriado de maio');
    add(monday(year, 5, -1), 'Feriado da primavera');
    add(monday(year, 8, -1), 'Feriado de verão');

    // A Christmas or Boxing Day that falls on a weekend moves to the next weekday still free.
    const christmas = year + '-12-25';
    const boxing = year + '-12-26';
    const christmasDay = weekday(christmas);
    if (christmasDay === 5)
    {
        add(christmas, 'Natal');
        add(year + '-12-28', 'Boxing Day (dia de compensação)');
    }
    else if (christmasDay === 6)
    {
        add(year + '-12-27', 'Natal (dia de compensação)');
        add(year + '-12-28', 'Boxing Day (dia de compensação)');
    }
    else if (christmasDay === 0)
    {
        add(boxing, 'Boxing Day');
        add(year + '-12-27', 'Natal (dia de compensação)');
    }
    else
    {
        add(christmas, 'Natal');
        add(boxing, 'Boxing Day');
    }
    return holidays;
}


/**
 * Unknown or missing codes (a database not yet migrated, a removed country) fall back to Portugal.
 */
export function normaliseCountry(code)
{
    for (const country of COUNTRIES)
    {
        if (country.code === code)
        {
            return code;
        }
    }
    return DEFAULT_COUNTRY;
}


export function countryName(code)
{
    const normalised = normaliseCountry(code);
    for (const country of COUNTRIES)
    {
        if (country.code === normalised)
        {
            return country.name;
        }
    }
    return '';
}


export function holidaysFor(code, year)
{
    if (normaliseCountry(code) === 'GB-ENG')
    {
        return englishHolidays(year);
    }
    return portugueseHolidays(year);
}


/**
 * Map ISO date -> [{ country, name, optional }] for every country in the list, in COUNTRIES order.
 * Used where several people (and so several countries) share one view.
 */
export function holidaysForCountries(codes, year)
{
    const wanted = new Set();
    for (const code of codes)
    {
        wanted.add(normaliseCountry(code));
    }
    const merged = new Map();
    for (const country of COUNTRIES)
    {
        if (!wanted.has(country.code))
        {
            continue;
        }
        for (const [date, holiday] of holidaysFor(country.code, year))
        {
            if (!merged.has(date))
            {
                merged.set(date, []);
            }
            merged.get(date).push({ country: country.code, name: holiday.name, optional: holiday.optional });
        }
    }
    return merged;
}
