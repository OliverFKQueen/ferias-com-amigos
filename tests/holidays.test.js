import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easterSunday, portugueseHolidays, englishHolidays, holidaysFor, holidaysForCountries, normaliseCountry, countryName } from '../holidays.js';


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


// Official England and Wales list from https://www.gov.uk/bank-holidays.json, without one-off holidays.
const GOV_UK =
{
    2021: ['2021-01-01', '2021-04-02', '2021-04-05', '2021-05-03', '2021-05-31', '2021-08-30', '2021-12-27', '2021-12-28'],
    2023: ['2023-01-02', '2023-04-07', '2023-04-10', '2023-05-01', '2023-05-29', '2023-08-28', '2023-12-25', '2023-12-26'],
    2024: ['2024-01-01', '2024-03-29', '2024-04-01', '2024-05-06', '2024-05-27', '2024-08-26', '2024-12-25', '2024-12-26'],
    2025: ['2025-01-01', '2025-04-18', '2025-04-21', '2025-05-05', '2025-05-26', '2025-08-25', '2025-12-25', '2025-12-26'],
    2026: ['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-08-31', '2026-12-25', '2026-12-28'],
    2027: ['2027-01-01', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30', '2027-12-27', '2027-12-28'],
    2028: ['2028-01-03', '2028-04-14', '2028-04-17', '2028-05-01', '2028-05-29', '2028-08-28', '2028-12-25', '2028-12-26'],
    2029: ['2029-01-01', '2029-03-30', '2029-04-02', '2029-05-07', '2029-05-28', '2029-08-27', '2029-12-25', '2029-12-26']
};


test('England bank holidays match the gov.uk list, substitute days included', () =>
{
    for (const year of Object.keys(GOV_UK))
    {
        const dates = [...englishHolidays(Number(year)).keys()].sort();
        assert.deepEqual(dates, GOV_UK[year], year);
    }
});


test('substitute days are named as such', () =>
{
    assert.equal(englishHolidays(2027).get('2027-12-27').name, 'Natal (dia de compensação)');
    assert.equal(englishHolidays(2026).get('2026-12-28').name, 'Boxing Day (dia de compensação)');
    assert.equal(englishHolidays(2028).get('2028-01-03').name, 'Ano Novo (dia de compensação)');
    assert.equal(englishHolidays(2026).get('2026-12-25').name, 'Natal');
});


test('unknown or missing country falls back to Portugal', () =>
{
    assert.equal(normaliseCountry(undefined), 'PT');
    assert.equal(normaliseCountry('XX'), 'PT');
    assert.equal(normaliseCountry('GB-ENG'), 'GB-ENG');
    assert.equal(countryName('GB-ENG'), 'Inglaterra');
    assert.equal(countryName(null), 'Portugal');
    assert.ok(holidaysFor(undefined, 2026).has('2026-06-10'));
    assert.ok(holidaysFor('GB-ENG', 2026).has('2026-08-31'));
    assert.ok(!holidaysFor('GB-ENG', 2026).has('2026-06-10'));
});


test('merged holidays list every country that has the day off, Portugal first', () =>
{
    const merged = holidaysForCountries(['GB-ENG', 'PT', 'PT'], 2026);
    assert.deepEqual(merged.get('2026-12-25').map((h) => h.country), ['PT', 'GB-ENG']);
    assert.deepEqual(merged.get('2026-06-10').map((h) => h.country), ['PT']);
    assert.deepEqual(merged.get('2026-12-28').map((h) => h.country), ['GB-ENG']);
    assert.equal(holidaysForCountries(['PT'], 2026).has('2026-12-28'), false);
});
