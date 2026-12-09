// Portuguese national holidays (Código do Trabalho, art. 234.º) plus Carnaval, which is optional (art. 235.º).
// Pure module: runs in the browser and in node:test.
import { addDays } from './ranking.js';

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
