import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankWindows, dayAvailability, addDays, toIso } from '../ranking.js';

const people = [
    { id: 'a', nome: 'Ana' },
    { id: 'b', nome: 'Bruno' },
    { id: 'c', nome: 'Carla' }
];

function buildDays(entries)
{
    const days = [];
    for (const [personId, from, to, estado] of entries)
    {
        let current = from;
        while (current <= to)
        {
            days.push({ pessoa_id: personId, data: current, estado: estado });
            current = addDays(current, 1);
        }
    }
    return days;
}


test('addDays crosses month and year boundaries', () =>
{
    assert.equal(addDays('2026-12-30', 3), '2027-01-02');
    assert.equal(addDays('2027-03-01', -1), '2027-02-28');
    assert.equal(toIso(new Date(2026, 0, 5)), '2026-01-05');
});


test('perfect window ranks first with everyone available', () =>
{
    const days = buildDays([
        ['a', '2027-07-05', '2027-07-11', 'marcado'],
        ['b', '2027-07-05', '2027-07-11', 'posso'],
        ['c', '2027-07-05', '2027-07-11', 'posso']
    ]);
    const result = rankWindows(people, days, { from: '2027-07-01', to: '2027-07-31', length: 7 });
    assert.equal(result[0].start, '2027-07-05');
    assert.equal(result[0].end, '2027-07-11');
    assert.equal(result[0].availableCount, 3);
    assert.equal(result[0].confirmedCount, 3);
    assert.deepEqual(result[0].missing, []);
    assert.deepEqual(result[0].pending, []);
});


test('a single "nao" day removes that person from the window', () =>
{
    const days = buildDays([
        ['a', '2027-07-01', '2027-07-31', 'posso'],
        ['b', '2027-07-01', '2027-07-31', 'posso'],
        ['c', '2027-07-01', '2027-07-31', 'posso'],
        ['c', '2027-07-10', '2027-07-10', 'nao']
    ]);
    const result = rankWindows(people, days, { from: '2027-07-01', to: '2027-07-20', length: 7 });
    const blocked = result.find((w) => w.start === '2027-07-08');
    assert.equal(blocked.availableCount, 2);
    assert.deepEqual(blocked.missing, [{ id: 'c', nome: 'Carla', days: ['2027-07-10'] }]);
    assert.equal(result[0].availableCount, 3);
    assert.equal(result[0].start, '2027-07-01');
});


test('score breaks ties: already booked beats "posso" beats unknown', () =>
{
    const days = buildDays([
        ['a', '2027-08-01', '2027-08-03', 'posso'],
        ['a', '2027-08-11', '2027-08-13', 'marcado']
    ]);
    const result = rankWindows([people[0]], days, { from: '2027-08-01', to: '2027-08-20', length: 3 });
    assert.equal(result[0].start, '2027-08-11');
    assert.equal(result[1].start, '2027-08-01');
    assert.ok(result[0].score > result[1].score);
});


test('unknown days count as available but score low', () =>
{
    const result = rankWindows(people, [], { from: '2027-09-01', to: '2027-09-05', length: 2 });
    assert.equal(result.length, 4);
    assert.equal(result[0].availableCount, 3);
    assert.equal(result[0].start, '2027-09-01');
    assert.equal(result[0].unknownCount, 6);
});


test('length bigger than range returns no windows', () =>
{
    const result = rankWindows(people, [], { from: '2027-09-01', to: '2027-09-03', length: 7 });
    assert.deepEqual(result, []);
});


test('startWeekday filters window starts', () =>
{
    const result = rankWindows(people, [], { from: '2027-09-01', to: '2027-09-30', length: 2, startWeekday: 6 });
    assert.ok(result.length > 0);
    for (const w of result)
    {
        assert.equal(new Date(w.start + 'T00:00:00').getDay(), 6);
    }
});


test('limit caps the number of results', () =>
{
    const result = rankWindows(people, [], { from: '2027-09-01', to: '2027-09-30', length: 2, limit: 5 });
    assert.equal(result.length, 5);
});


test('distinct skips windows overlapping a better one', () =>
{
    const days = buildDays([
        ['a', '2027-07-05', '2027-07-11', 'marcado'],
        ['a', '2027-07-20', '2027-07-26', 'posso']
    ]);
    const result = rankWindows([people[0]], days, { from: '2027-07-01', to: '2027-07-31', length: 7, distinct: true, limit: 3 });
    assert.equal(result[0].start, '2027-07-05');
    assert.equal(result[1].start, '2027-07-20');
    for (let i = 0; i < result.length; i++)
    {
        for (let j = i + 1; j < result.length; j++)
        {
            const overlap = result[i].start <= result[j].end && result[j].start <= result[i].end;
            assert.equal(overlap, false);
        }
    }
});


test('confirmed people rank above windows nobody answered', () =>
{
    const days = buildDays([
        ['a', '2027-07-05', '2027-07-07', 'posso'],
        ['b', '2027-07-05', '2027-07-07', 'posso'],
        ['c', '2027-07-06', '2027-07-06', 'nao']
    ]);
    const result = rankWindows(people, days, { from: '2027-07-01', to: '2027-07-31', length: 3 });
    assert.equal(result[0].start, '2027-07-05');
    assert.equal(result[0].confirmedCount, 2);
    assert.equal(result[0].availableCount, 2);
    const silent = result.find((w) => w.start === '2027-07-20');
    assert.equal(silent.confirmedCount, 0);
    assert.equal(silent.availableCount, 3);
    assert.deepEqual(silent.pending.map((p) => p.nome), ['Ana', 'Bruno', 'Carla']);
});


test('dayAvailability groups people per state', () =>
{
    const days = [
        { pessoa_id: 'a', data: '2027-07-01', estado: 'marcado' },
        { pessoa_id: 'b', data: '2027-07-01', estado: 'nao' }
    ];
    const info = dayAvailability(people, days).get('2027-07-01');
    assert.deepEqual(info.marcado.map((p) => p.nome), ['Ana']);
    assert.deepEqual(info.nao.map((p) => p.nome), ['Bruno']);
    assert.deepEqual(info.unknown.map((p) => p.nome), ['Carla']);
    assert.equal(info.availableCount, 2);
});
