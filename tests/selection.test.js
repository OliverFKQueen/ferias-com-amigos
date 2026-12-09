import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dateRange, tapDay } from '../selection.js';


test('dateRange lists every day between two dates', () =>
{
    assert.deepEqual(dateRange('2027-07-10', '2027-07-12', '2027-01-01', 400), ['2027-07-10', '2027-07-11', '2027-07-12']);
});


test('dateRange accepts the end before the start', () =>
{
    assert.deepEqual(dateRange('2027-07-12', '2027-07-10', '2027-01-01', 400), ['2027-07-10', '2027-07-11', '2027-07-12']);
});


test('dateRange never includes days before today', () =>
{
    const dates = dateRange('2026-12-01', '2026-12-12', '2026-12-09', 400);
    assert.equal(dates[0], '2026-12-09');
    assert.equal(dates.length, 4);
});


test('dateRange stops one past the limit so callers can reject it', () =>
{
    assert.equal(dateRange('2027-01-01', '2028-12-31', '2027-01-01', 400).length, 401);
});


test('first tap only remembers the start', () =>
{
    assert.deepEqual(tapDay(null, '2027-07-10'), { pending: '2027-07-10', range: null });
});


test('second tap returns the range even when it goes backwards', () =>
{
    assert.deepEqual(tapDay('2027-07-10', '2027-07-05'), { pending: null, range: ['2027-07-10', '2027-07-05'] });
});


test('tapping the same day twice selects just that day', () =>
{
    assert.deepEqual(tapDay('2027-07-10', '2027-07-10'), { pending: null, range: ['2027-07-10', '2027-07-10'] });
});
