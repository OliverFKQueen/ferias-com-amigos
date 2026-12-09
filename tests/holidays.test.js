import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easterSunday, portugueseHolidays } from '../holidays.js';


test('Easter Sunday for known years', () =>
{
    assert.equal(easterSunday(2025), '2025-04-20');
    assert.equal(easterSunday(2026), '2026-04-05');
    assert.equal(easterSunday(2027), '2027-03-28');
    assert.equal(easterSunday(2028), '2028-04-16');
});


test('2026 has the 13 mandatory national holidays plus optional Carnaval', () =>
{
    const holidays = portugueseHolidays(2026);
    const mandatory = [...holidays.values()].filter((h) => !h.optional);
    assert.equal(mandatory.length, 13);
    assert.equal(holidays.get('2026-04-03').name, 'Sexta-feira Santa');
    assert.equal(holidays.get('2026-04-05').name, 'Páscoa');
    assert.equal(holidays.get('2026-06-04').name, 'Corpo de Deus');
    assert.equal(holidays.get('2026-02-17').name, 'Carnaval');
    assert.equal(holidays.get('2026-02-17').optional, true);
    for (const fixed of ['2026-01-01', '2026-04-25', '2026-05-01', '2026-06-10', '2026-08-15', '2026-10-05', '2026-11-01', '2026-12-01', '2026-12-08', '2026-12-25'])
    {
        assert.ok(holidays.has(fixed), fixed);
    }
});


test('movable holidays follow Easter in 2027', () =>
{
    const holidays = portugueseHolidays(2027);
    assert.equal(holidays.get('2027-02-09').name, 'Carnaval');
    assert.equal(holidays.get('2027-03-26').name, 'Sexta-feira Santa');
    assert.equal(holidays.get('2027-05-27').name, 'Corpo de Deus');
});
