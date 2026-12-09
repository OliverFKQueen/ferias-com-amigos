// Pure day-selection logic shared by mouse drag and touch taps. No DOM: runs in the browser and in node:test.
import { addDays } from './ranking.js';


/**
 * Every ISO date between a and b (either order), clipped so it never starts before today.
 * Stops at max + 1 dates: the extra one lets the caller tell "too big" apart from "exactly max".
 */
export function dateRange(a, b, today, max)
{
    let from = a;
    let to = b;
    if (from > to)
    {
        from = b;
        to = a;
    }
    if (from < today)
    {
        from = today;
    }
    const dates = [];
    let current = from;
    while (current <= to && dates.length <= max)
    {
        dates.push(current);
        current = addDays(current, 1);
    }
    return dates;
}


/**
 * Two-tap selection: the first tap remembers the start, the second closes the range.
 * Returns the new pending start and, on the second tap, the [start, end] pair to apply.
 */
export function tapDay(pending, date)
{
    if (!pending)
    {
        return { pending: date, range: null };
    }
    return { pending: null, range: [pending, date] };
}
