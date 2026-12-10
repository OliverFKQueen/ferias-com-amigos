import { getGroup, login, addPerson, setDays, setCountry, isDemo } from './api.js';
import { rankWindows, dayAvailability, addDays, toIso } from './ranking.js';
import { COUNTRIES, countryName, normaliseCountry, holidaysForCountries } from './holidays.js';
import { dateRange, tapDay } from './selection.js';

const POLL_MS = 60000;
const MAX_SELECTION = 400;                                      // matches the guard in definir_dias
const YEARS_AHEAD = 2;                                          // year picker: current year + 2
const LENGTHS = [3, 5, 7, 10, 14];
const MAX_CARDS = 9;
const PAGES = ['calendario', 'todos', 'melhores', 'definicoes'];   // hash routes; the first is the default
const STATE_LABELS = { marcado: 'Férias marcadas', posso: 'Posso tirar', nao: 'Não posso' };
const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];                       // Monday-first header
const WEEKDAY_NAMES = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];     // indexed by getDay()
const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTH_LONG = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const params = new URLSearchParams(location.search);
const code = isDemo() ? 'demo' : (params.get('g') || '');
const sessionKey = 'ferias.sessao.' + code;
const savedSession = readSession();

const state =
{
    group: { nome: '', pessoas: [], dias: [] },
    me: savedSession.id,
    // Kept so every write can be authenticated server-side; the password is just the person's name.
    password: savedSession.senha,
    loginChoice: '',                                            // person picked in the login dialog
    active: 'marcado',
    view: 'me',                                                 // 'me' (paint my days) or 'group' (heatmap)
    year: defaultYear(),
    length: 7,
    page: pageFromHash(),
    scrollTo: '',                                               // date to bring into view after switching page
    // "Todos" page filters. Hidden people are stored (not shown ones) so newcomers appear by default.
    allMonth: defaultMonth(defaultYear()),
    allStates: new Set(['marcado', 'posso', 'nao']),
    allHiddenPeople: new Set(),
    drag: null,                                                 // { anchor, current } while selecting
    tapStart: '',                                               // first tapped day of a two-tap selection
    sheetDate: '',                                              // day shown in the group-view detail panel
    lastPointer: 'mouse',                                       // pointerType of the last press on the calendar
    highlight: null,                                            // { start, end } of the clicked suggestion
    saving: false,
    loaded: false,                                              // background polls must not repeat first-load behaviour
    openedOnToday: false                                        // the calendar jumps to today's month only once per load
};

const el =
{
    groupName: document.getElementById('group-name'),
    demoBadge: document.getElementById('demo-badge'),
    yearPicker: document.getElementById('year-picker'),
    whoAvatar: document.getElementById('who-avatar'),
    whoLabel: document.getElementById('who-label'),
    switchPerson: document.getElementById('switch-person'),
    message: document.getElementById('message'),
    bestSub: document.getElementById('best-sub'),
    lengthChips: document.getElementById('length-chips'),
    windowList: document.getElementById('window-list'),
    menuOpen: document.getElementById('menu-open'),
    menuClose: document.getElementById('menu-close'),
    drawer: document.getElementById('drawer'),
    drawerBackdrop: document.getElementById('drawer-backdrop'),
    drawerSwitch: document.getElementById('drawer-switch'),
    pageCalendario: document.getElementById('page-calendario'),
    pageMelhores: document.getElementById('page-melhores'),
    pageTodos: document.getElementById('page-todos'),
    pageDefinicoes: document.getElementById('page-definicoes'),
    settingsPeople: document.getElementById('settings-people'),
    settingsHint: document.getElementById('settings-hint'),
    calLegendHolidays: document.getElementById('cal-legend-holidays'),
    allLegendHolidays: document.getElementById('all-legend-holidays'),
    allMonths: document.getElementById('all-months'),
    allStates: document.getElementById('all-states'),
    allPeople: document.getElementById('all-people'),
    allGrid: document.getElementById('all-grid'),
    allFilters: document.getElementById('all-filters'),
    allFiltersToggle: document.getElementById('all-filters-toggle'),
    top: document.querySelector('.top'),
    meTools: document.getElementById('me-tools'),
    groupLegend: document.getElementById('group-legend'),
    toolHint: document.getElementById('tool-hint'),
    tapBar: document.getElementById('tap-bar'),
    tapBarText: document.getElementById('tap-bar-text'),
    tapCancel: document.getElementById('tap-cancel'),
    daySheet: document.getElementById('day-sheet'),
    daySheetHoliday: document.getElementById('day-sheet-holiday'),
    daySheetTitle: document.getElementById('day-sheet-title'),
    daySheetSummary: document.getElementById('day-sheet-summary'),
    daySheetGroups: document.getElementById('day-sheet-groups'),
    daySheetClose: document.getElementById('day-sheet-close'),
    calendar: document.getElementById('calendar'),
    loginDialog: document.getElementById('login-dialog'),
    loginForm: document.getElementById('login-form'),
    loginNames: document.getElementById('login-names'),
    loginPassword: document.getElementById('login-password'),
    loginError: document.getElementById('login-error'),
    loginCancel: document.getElementById('login-cancel'),
    addForm: document.getElementById('add-person-form'),
    addName: document.getElementById('add-person-name')
};


// #region Helpers

// "Todos" page opens on the current month when showing the current year, otherwise on January.
function defaultMonth(year)
{
    const now = new Date();
    if (year === now.getFullYear())
    {
        return now.getMonth();
    }
    return 0;
}


// In the last month of the year there is little left to plan, so open on the next one.
function defaultYear()
{
    const now = new Date();
    const endOfYear = new Date(now.getFullYear(), 11, 31);
    if (endOfYear - now < 31 * 86400000)
    {
        return now.getFullYear() + 1;
    }
    return now.getFullYear();
}

function todayIso()
{
    return toIso(new Date());
}


function firstOfMonth(year, monthIndex)
{
    return year + '-' + String(monthIndex + 1).padStart(2, '0') + '-01';
}


function lastOfMonth(year, monthIndex)
{
    return toIso(new Date(year, monthIndex + 1, 0));
}


function parseLocal(iso)
{
    const parts = iso.split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}


// Built by hand: pt-PT Intl output varies between browsers ("qua." vs "quarta", "13/01" vs "13 jan").
function formatDate(iso)
{
    const date = parseLocal(iso);
    return WEEKDAY_NAMES[date.getDay()] + ', ' + date.getDate() + ' ' + MONTH_SHORT[date.getMonth()];
}


// "13 a 19 jan" or "29 jan a 4 fev".
function formatRange(start, end)
{
    const a = parseLocal(start);
    const b = parseLocal(end);
    if (a.getMonth() === b.getMonth())
    {
        return a.getDate() + ' a ' + b.getDate() + ' ' + MONTH_SHORT[b.getMonth()];
    }
    return a.getDate() + ' ' + MONTH_SHORT[a.getMonth()] + ' a ' + b.getDate() + ' ' + MONTH_SHORT[b.getMonth()];
}


function namesOf(list)
{
    const names = [];
    for (const p of list)
    {
        names.push(p.nome);
    }
    return names.join(', ');
}


function initials(name)
{
    return name.trim().slice(0, 2).toUpperCase();
}


function showMessage(text, kind)
{
    if (!text)
    {
        el.message.hidden = true;
        return;
    }
    el.message.textContent = text;
    el.message.className = 'message' + (kind === 'info' ? ' info' : '');
    el.message.hidden = false;
}


// Rankable range: the shown year, never before today.
function rangeForYear()
{
    const start = state.year + '-01-01';
    const today = todayIso();
    let from = start;
    if (today > start)
    {
        from = today;
    }
    return { from: from, to: state.year + '-12-31' };
}

// #endregion


// #region Holidays

function countryOf(person)
{
    return normaliseCountry(person ? person.pais : '');
}


function countriesOf(people)
{
    const codes = [];
    for (const person of people)
    {
        codes.push(countryOf(person));
    }
    return codes;
}


// "Os meus dias" shows the holidays of my own company; shared views show every country in the group.
function calendarCountries()
{
    if (state.view === 'me')
    {
        return [countryOf(findPerson(state.me))];
    }
    return countriesOf(state.group.pessoas);
}


function holidayName(holiday)
{
    if (holiday.optional)
    {
        return holiday.name + ' (facultativo)';
    }
    return holiday.name;
}


// With a single country in view its name adds nothing; with several, each line says whose holiday it is.
function holidayLines(list, withCountry)
{
    const lines = [];
    for (const holiday of list)
    {
        if (withCountry)
        {
            lines.push(countryName(holiday.country) + ': ' + holidayName(holiday));
        }
        else
        {
            lines.push(holidayName(holiday));
        }
    }
    return lines;
}


function allOptional(list)
{
    for (const holiday of list)
    {
        if (!holiday.optional)
        {
            return false;
        }
    }
    return true;
}


// Drawn in CSS from inline SVG: flag emoji render as two letters on Windows.
function makeFlag(country, optional)
{
    const flag = document.createElement('i');
    flag.className = 'flag flag-' + country;
    if (optional)
    {
        flag.classList.add('optional');
    }
    flag.setAttribute('aria-hidden', 'true');
    return flag;
}


function makeFlags(list)
{
    const box = document.createElement('span');
    box.className = 'flags';
    for (const holiday of list)
    {
        box.appendChild(makeFlag(holiday.country, holiday.optional));
    }
    return box;
}


function uniqueCountries(codes)
{
    const wanted = new Set(codes);
    const ordered = [];
    for (const country of COUNTRIES)
    {
        if (wanted.has(country.code))
        {
            ordered.push(country.code);
        }
    }
    return ordered;
}


// One entry per country in view, plus Carnaval whenever Portugal is one of them.
function renderHolidayLegend(container, codes)
{
    container.replaceChildren();
    const countries = uniqueCountries(codes);
    for (const country of countries)
    {
        const item = document.createElement('span');
        item.appendChild(makeFlag(country, false));
        let label = 'Feriado';
        if (countries.length > 1)
        {
            label = 'Feriado em ' + countryName(country);
        }
        item.appendChild(document.createTextNode(label));
        container.appendChild(item);
    }
    if (countries.includes('PT'))
    {
        const item = document.createElement('span');
        item.appendChild(makeFlag('PT', true));
        item.appendChild(document.createTextNode('Carnaval (facultativo)'));
        container.appendChild(item);
    }
}

// #endregion


// #region Data

async function reload()
{
    try
    {
        state.group = await getGroup(code);
        const firstLoad = !state.loaded;
        state.loaded = true;
        if (state.me && !findPerson(state.me))
        {
            logout();
        }
        render();
        if (firstLoad)
        {
            openOnTodayOnce();
        }
        if (!state.me)
        {
            openLogin(false);
        }
    }
    catch (error)
    {
        showMessage(error.message);
    }
}


function findPerson(id)
{
    for (const p of state.group.pessoas)
    {
        if (p.id === id)
        {
            return p;
        }
    }
    return null;
}


function readSession()
{
    try
    {
        const saved = JSON.parse(localStorage.getItem(sessionKey) || '{}');
        return { id: saved.id || '', senha: saved.senha || '' };
    }
    catch (error)
    {
        return { id: '', senha: '' };
    }
}


function saveSession(id, password)
{
    state.me = id;
    state.password = password;
    clearTapStart();
    localStorage.setItem(sessionKey, JSON.stringify({ id: id, senha: password }));
}


function logout()
{
    state.me = '';
    state.password = '';
    clearTapStart();
    localStorage.removeItem(sessionKey);
}


async function applySelection(dates)
{
    if (dates.length === 0)
    {
        return;
    }
    if (dates.length > MAX_SELECTION)
    {
        showMessage('Seleção demasiado grande (máximo ' + MAX_SELECTION + ' dias).');
        return;
    }

    const estado = state.active || null;
    applyLocally(state.me, dates, estado);
    render();

    state.saving = true;
    try
    {
        await setDays(code, state.me, state.password, dates, estado);
        showMessage('');
    }
    catch (error)
    {
        showMessage('Não foi possível guardar: ' + error.message);
        if (error.message.startsWith('Password errada'))
        {
            logout();
        }
        await reload();
    }
    finally
    {
        state.saving = false;
    }
}


// Optimistic update so the calendar reacts immediately; the server call follows.
function applyLocally(personId, dates, estado)
{
    const set = new Set(dates);
    const kept = [];
    for (const d of state.group.dias)
    {
        if (d.pessoa_id === personId && set.has(d.data))
        {
            continue;
        }
        kept.push(d);
    }
    if (estado)
    {
        for (const date of dates)
        {
            kept.push({ pessoa_id: personId, data: date, estado: estado });
        }
    }
    state.group.dias = kept;
}

// #endregion


// #region Rendering

function render()
{
    el.groupName.textContent = state.group.nome || 'Férias com amigos';
    document.title = el.groupName.textContent;
    renderPage();
    renderWho();
    renderYearPicker();
    renderToolbar();
    renderCalendar();
    renderDaySheet();
    renderSuggestions();
    renderAll();
    renderSettings();
}


function renderWho()
{
    const person = findPerson(state.me);
    if (person)
    {
        el.whoAvatar.textContent = initials(person.nome);
        el.whoAvatar.hidden = false;
        el.whoLabel.textContent = person.nome;
        el.switchPerson.textContent = 'Trocar';
        return;
    }
    el.whoAvatar.hidden = true;
    el.whoLabel.textContent = '';
    el.switchPerson.textContent = 'Entrar';
}


function renderYearPicker()
{
    el.yearPicker.replaceChildren();
    const current = new Date().getFullYear();
    for (let year = current; year <= current + YEARS_AHEAD; year++)
    {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'year-btn';
        button.textContent = String(year);
        button.setAttribute('aria-pressed', String(year === state.year));
        button.addEventListener('click', () =>
        {
            state.year = year;
            state.highlight = null;
            state.tapStart = '';
            state.sheetDate = '';
            state.allMonth = defaultMonth(year);
            render();
            scrollToCurrentMonth(true);
        });
        el.yearPicker.appendChild(button);
    }
}


function renderToolbar()
{
    for (const tab of document.querySelectorAll('.tab'))
    {
        tab.setAttribute('aria-selected', String(tab.dataset.view === state.view));
    }
    const isMe = state.view === 'me';
    el.meTools.hidden = !isMe;
    el.groupLegend.hidden = isMe;
    el.toolHint.textContent = hintText(isMe);
    renderTapBar(isMe);
    el.calendar.classList.toggle('view-group', !isMe);
}


// Touch screens get their own wording: there is no hover and no drag there.
function hintText(isMe)
{
    const touch = window.matchMedia('(any-pointer: coarse)').matches;
    const mouse = window.matchMedia('(any-pointer: fine)').matches;
    if (!isMe)
    {
        if (touch && mouse)
        {
            return 'Quanto mais escuro, mais amigos podem. Passa o rato, clica ou toca num dia para ver quem.';
        }
        if (touch)
        {
            return 'Quanto mais escuro, mais amigos podem. Toca num dia para ver quem.';
        }
        return 'Quanto mais escuro, mais amigos podem. Passa o rato por cima de um dia, ou clica, para ver quem.';
    }
    if (touch && mouse)
    {
        return 'Escolhe um estado e arrasta com o rato, ou toca no primeiro e no último dia.';
    }
    if (touch)
    {
        return 'Escolhe um estado e toca no primeiro e no último dia.';
    }
    return 'Escolhe um estado e clica ou arrasta sobre os dias.';
}


// Fixed to the bottom of the screen: after scrolling to another month the hint above is out of sight.
function renderTapBar(isMe)
{
    if (!isMe || !state.tapStart)
    {
        el.tapBar.hidden = true;
        return;
    }
    el.tapBarText.textContent = 'Desde ' + formatDate(state.tapStart) + '. Toca no último dia, ou no mesmo para marcar só esse.';
    el.tapBar.hidden = false;
}


function renderCalendar()
{
    const people = state.group.pessoas;
    const myDays = new Map();
    for (const d of state.group.dias)
    {
        if (d.pessoa_id === state.me)
        {
            myDays.set(d.data, d.estado);
        }
    }
    const context =
    {
        people: people,
        myDays: myDays,
        availability: dayAvailability(people, state.group.dias),
        today: todayIso(),
        holidays: holidaysForCountries(calendarCountries(), state.year),
        severalCountries: uniqueCountries(calendarCountries()).length > 1
    };
    renderHolidayLegend(el.calLegendHolidays, calendarCountries());

    el.calendar.replaceChildren();
    for (let m = 0; m < 12; m++)
    {
        el.calendar.appendChild(renderMonth(m, context));
    }
    paintSelection();
}


function renderMonth(monthIndex, context)
{
    const firstDay = firstOfMonth(state.year, monthIndex);
    const box = document.createElement('div');
    box.className = 'month';
    if (lastOfMonth(state.year, monthIndex) < context.today)
    {
        box.classList.add('past-month');
    }

    const title = document.createElement('h3');
    title.textContent = MONTH_LONG[monthIndex];
    box.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'grid';
    for (let i = 0; i < WEEKDAYS.length; i++)
    {
        const head = document.createElement('div');
        head.className = i >= 5 ? 'dow weekend-dow' : 'dow';
        head.textContent = WEEKDAYS[i];
        grid.appendChild(head);
    }

    // Monday-first offset: getDay() is 0 for Sunday.
    const offset = (parseLocal(firstDay).getDay() + 6) % 7;
    for (let i = 0; i < offset; i++)
    {
        const blank = document.createElement('div');
        blank.className = 'blank';
        grid.appendChild(blank);
    }

    const month = firstDay.slice(0, 7);
    let date = firstDay;
    while (date.slice(0, 7) === month)
    {
        grid.appendChild(renderDay(date, context));
        date = addDays(date, 1);
    }

    box.appendChild(grid);
    return box;
}


function renderDay(date, context)
{
    const cell = document.createElement('div');
    cell.className = 'day';
    cell.dataset.date = date;
    cell.textContent = String(Number(date.slice(8)));

    const weekdayIndex = parseLocal(date).getDay();
    if (weekdayIndex === 0 || weekdayIndex === 6)
    {
        cell.classList.add('weekend');
    }
    if (date === context.today)
    {
        cell.classList.add('today');
    }
    const holidays = context.holidays.get(date);
    if (holidays)
    {
        if (allOptional(holidays))
        {
            cell.classList.add('holiday-optional');
        }
        else
        {
            cell.classList.add('holiday');
        }
        cell.appendChild(makeFlags(holidays));
        cell.dataset.holiday = holidayLines(holidays, context.severalCountries).join('\n');
        cell.title = cell.dataset.holiday;
    }
    if (date < context.today)
    {
        cell.classList.add('past');
        return cell;
    }
    if (state.highlight && date >= state.highlight.start && date <= state.highlight.end)
    {
        cell.classList.add('in-window');
    }

    if (state.view === 'me')
    {
        const myState = context.myDays.get(date);
        if (myState)
        {
            cell.classList.add('s-' + myState);
        }
        return cell;
    }

    decorateGroupDay(cell, date, context);
    return cell;
}


// Heatmap: 5 buckets by share of friends who confirmed (marcado or posso).
function decorateGroupDay(cell, date, context)
{
    const people = context.people;
    const info = context.availability.get(date);
    let confirmed = 0;
    let blocked = 0;
    if (info)
    {
        confirmed = info.marcado.length + info.posso.length;
        blocked = info.nao.length;
    }

    let bucket = 0;
    if (people.length > 0 && confirmed > 0)
    {
        const share = confirmed / people.length;
        if (share >= 1)
        {
            bucket = 4;
        }
        else if (share >= 0.66)
        {
            bucket = 3;
        }
        else if (share >= 0.33)
        {
            bucket = 2;
        }
        else
        {
            bucket = 1;
        }
    }
    cell.classList.add('h' + bucket);

    if (blocked > 0)
    {
        cell.classList.add('has-no');
    }
    if (date === state.sheetDate)
    {
        cell.classList.add('sheet-day');
    }
    cell.title = buildTooltip(buildDayDetails(date, people, info, cell.dataset.holiday || ''));
}


/**
 * What the group knows about one day, shared by the hover tooltip and the tap panel so both always agree.
 * groups only lists states somebody is in; with no answers at all, everybody is "Sem resposta".
 */
function buildDayDetails(date, people, info, holiday)
{
    let confirmed = 0;
    const groups = [];
    if (info)
    {
        confirmed = info.marcado.length + info.posso.length;
        const all =
        [
            { key: 'marcado', label: 'Férias marcadas', list: info.marcado },
            { key: 'posso', label: 'Podem tirar', list: info.posso },
            { key: 'nao', label: 'Não podem', list: info.nao },
            { key: 'unknown', label: 'Sem resposta', list: info.unknown }
        ];
        for (const group of all)
        {
            if (group.list.length > 0)
            {
                groups.push({ key: group.key, label: group.label, names: namesOf(group.list) });
            }
        }
    }
    else if (people.length > 0)
    {
        groups.push({ key: 'unknown', label: 'Sem resposta', names: namesOf(people) });
    }
    return {
        answered: Boolean(info),
        title: formatDate(date),
        holiday: holiday,
        summary: confirmed + ' de ' + people.length + ' podem',
        groups: groups
    };
}


// The hover tooltip keeps its old shape: no "Sem resposta" line when nobody answered that day.
function buildTooltip(details)
{
    const lines = [];
    if (details.holiday)
    {
        lines.push(details.holiday);
    }
    lines.push(details.title + ' · ' + details.summary);
    if (!details.answered)
    {
        return lines.join('\n');
    }
    for (const group of details.groups)
    {
        lines.push(group.label + ': ' + group.names);
    }
    return lines.join('\n');
}


function openDaySheet(date)
{
    state.sheetDate = date;
    renderDaySheet();
    for (const cell of el.calendar.querySelectorAll('.day'))
    {
        cell.classList.toggle('sheet-day', cell.dataset.date === date);
    }
}


function closeDaySheet()
{
    if (!state.sheetDate)
    {
        return;
    }
    state.sheetDate = '';
    renderDaySheet();
    for (const cell of el.calendar.querySelectorAll('.day.sheet-day'))
    {
        cell.classList.remove('sheet-day');
    }
}


function renderDaySheet()
{
    const date = state.sheetDate;
    if (!date || state.view !== 'group' || state.page !== 'calendario')
    {
        el.daySheet.hidden = true;
        return;
    }
    const people = state.group.pessoas;
    const info = dayAvailability(people, state.group.dias).get(date);
    const countries = countriesOf(people);
    const holidays = holidaysForCountries(countries, state.year).get(date) || [];
    const several = uniqueCountries(countries).length > 1;
    const details = buildDayDetails(date, people, info, holidayLines(holidays, several).join('\n'));

    el.daySheetHoliday.replaceChildren();
    for (const holiday of holidays)
    {
        const line = document.createElement('span');
        line.appendChild(makeFlag(holiday.country, holiday.optional));
        line.appendChild(document.createTextNode(holidayLines([holiday], several)[0]));
        el.daySheetHoliday.appendChild(line);
    }
    el.daySheetHoliday.hidden = holidays.length === 0;
    el.daySheetTitle.textContent = details.title;
    el.daySheetSummary.textContent = details.summary;
    el.daySheetGroups.replaceChildren();
    for (const group of details.groups)
    {
        const term = document.createElement('dt');
        term.className = 'g-' + group.key;
        term.textContent = group.label;
        const names = document.createElement('dd');
        names.textContent = group.names;
        el.daySheetGroups.appendChild(term);
        el.daySheetGroups.appendChild(names);
    }
    el.daySheet.hidden = false;
}


function renderLengthChips()
{
    el.lengthChips.replaceChildren();
    for (const length of LENGTHS)
    {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip';
        chip.setAttribute('role', 'radio');
        chip.setAttribute('aria-checked', String(length === state.length));
        chip.textContent = length + ' dias';
        chip.addEventListener('click', () =>
        {
            state.length = length;
            state.highlight = null;
            render();
        });
        el.lengthChips.appendChild(chip);
    }
}


function renderSuggestions()
{
    renderLengthChips();
    el.windowList.replaceChildren();

    const people = state.group.pessoas;
    const range = rangeForYear();
    el.bestSub.textContent = 'Janelas de ' + state.length + ' dias em ' + state.year + ', ordenadas por quem pode ir.';

    if (people.length === 0)
    {
        return;
    }

    const all = rankWindows(people, state.group.dias,
    {
        from: range.from,
        to: range.to,
        length: state.length,
        distinct: true,
        limit: MAX_CARDS
    });

    // A window nobody confirmed is not a suggestion, just noise.
    const useful = [];
    for (const w of all)
    {
        if (w.confirmedCount > 0)
        {
            useful.push(w);
        }
    }

    if (useful.length === 0)
    {
        const empty = document.createElement('div');
        empty.className = 'empty-card';
        empty.textContent = 'Ainda ninguém marcou dias disponíveis em ' + state.year + '. Marca os teus em "Os meus dias" e as sugestões aparecem aqui.';
        el.windowList.appendChild(empty);
        return;
    }

    for (let i = 0; i < useful.length; i++)
    {
        el.windowList.appendChild(renderWindowCard(useful[i], i, people.length));
    }
}


function renderWindowCard(w, rank, total)
{
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'best-card';
    if (state.highlight && state.highlight.start === w.start && state.highlight.end === w.end)
    {
        card.classList.add('active');
    }
    if (w.confirmedCount === total)
    {
        card.classList.add('perfect');
    }

    const top = document.createElement('div');
    top.className = 'card-top';
    const rankLabel = document.createElement('span');
    rankLabel.className = 'rank';
    rankLabel.textContent = '#' + (rank + 1);
    const days = document.createElement('span');
    days.className = 'weekdays';
    days.textContent = WEEKDAY_NAMES[parseLocal(w.start).getDay()] + ' a ' + WEEKDAY_NAMES[parseLocal(w.end).getDay()];
    top.appendChild(rankLabel);
    top.appendChild(days);
    card.appendChild(top);

    const dates = document.createElement('div');
    dates.className = 'card-dates';
    dates.textContent = formatRange(w.start, w.end);
    card.appendChild(dates);

    const meter = document.createElement('div');
    meter.className = 'meter';
    const fill = document.createElement('i');
    fill.style.width = Math.round(w.confirmedCount / total * 100) + '%';
    meter.appendChild(fill);
    card.appendChild(meter);

    const count = document.createElement('div');
    count.className = 'card-count';
    if (w.confirmedCount === total)
    {
        count.textContent = 'Todos podem';
    }
    else
    {
        count.textContent = w.confirmedCount + ' de ' + total + ' podem';
    }
    card.appendChild(count);

    if (w.missing.length > 0)
    {
        appendCardLine(card, 'card-no', 'Não podem: ' + namesOf(w.missing));
    }
    if (w.pending.length > 0)
    {
        appendCardLine(card, 'card-pending', w.pending.length + ' ainda sem resposta');
        card.title = 'Sem resposta: ' + namesOf(w.pending);
    }
    appendCardLine(card, 'card-link', 'Ver no calendário');

    card.addEventListener('click', () =>
    {
        state.highlight = { start: w.start, end: w.end };
        state.view = 'group';
        state.scrollTo = w.start;
        location.hash = '#calendario';
    });
    return card;
}


function appendCardLine(card, className, text)
{
    const line = document.createElement('div');
    line.className = className;
    line.textContent = text;
    card.appendChild(line);
}

// #endregion


// #region Todos (people x days grid)

function renderAll()
{
    renderAllMonths();
    renderAllStates();
    renderAllPeople();
    renderAllFiltersToggle();
    renderAllGrid();
}


// On phones the state and people filters fold away; the button says how many things they are hiding.
function renderAllFiltersToggle()
{
    let hidden = 0;
    for (const key of Object.keys(STATE_LABELS))
    {
        if (!state.allStates.has(key))
        {
            hidden++;
        }
    }
    for (const person of state.group.pessoas)
    {
        if (state.allHiddenPeople.has(person.id))
        {
            hidden++;
        }
    }
    let label = 'Filtros';
    if (hidden === 1)
    {
        label = 'Filtros · 1 oculto';
    }
    else if (hidden > 1)
    {
        label = 'Filtros · ' + hidden + ' ocultos';
    }
    el.allFiltersToggle.textContent = label;
    el.allFiltersToggle.setAttribute('aria-expanded', String(el.allFilters.classList.contains('open')));
}


// Keeps the chosen month fully visible inside the sideways-scrolling strip, without moving the page.
function revealActiveMonth()
{
    const strip = el.allMonths;
    const pill = strip.querySelector('[aria-checked="true"]');
    if (!pill || strip.clientWidth === 0)
    {
        return;
    }
    const margin = 20;                                          // clears the faded edge of the strip
    const left = pill.offsetLeft;
    const right = left + pill.offsetWidth;
    if (left - margin < strip.scrollLeft)
    {
        strip.scrollLeft = left - margin;
        return;
    }
    if (right + margin > strip.scrollLeft + strip.clientWidth)
    {
        strip.scrollLeft = right + margin - strip.clientWidth;
    }
}


function makeChip(label, checked, onClick, extraClass)
{
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = extraClass ? 'chip ' + extraClass : 'chip';
    chip.setAttribute('aria-pressed', String(checked));
    chip.textContent = label;
    chip.addEventListener('click', onClick);
    return chip;
}


function renderAllMonths()
{
    el.allMonths.replaceChildren();
    for (let m = 0; m < 12; m++)
    {
        const pill = makeChip(MONTH_SHORT[m], m === state.allMonth, () =>
        {
            state.allMonth = m;
            renderAll();
        }, 'month-pill');
        pill.setAttribute('role', 'radio');
        pill.setAttribute('aria-checked', String(m === state.allMonth));
        el.allMonths.appendChild(pill);
    }
    revealActiveMonth();
}


function renderAllStates()
{
    el.allStates.replaceChildren();
    for (const key of Object.keys(STATE_LABELS))
    {
        el.allStates.appendChild(makeChip(STATE_LABELS[key], state.allStates.has(key), () =>
        {
            if (state.allStates.has(key))
            {
                state.allStates.delete(key);
            }
            else
            {
                state.allStates.add(key);
            }
            renderAll();
        }, 'state-chip s-' + key));
    }
}


function renderAllPeople()
{
    el.allPeople.replaceChildren();
    for (const person of state.group.pessoas)
    {
        el.allPeople.appendChild(makeChip(person.nome, !state.allHiddenPeople.has(person.id), () =>
        {
            if (state.allHiddenPeople.has(person.id))
            {
                state.allHiddenPeople.delete(person.id);
            }
            else
            {
                state.allHiddenPeople.add(person.id);
            }
            renderAll();
        }));
    }
}


function visiblePeople()
{
    const list = [];
    for (const person of state.group.pessoas)
    {
        if (!state.allHiddenPeople.has(person.id))
        {
            list.push(person);
        }
    }
    return list;
}


function renderAllGrid()
{
    const grid = el.allGrid;
    grid.replaceChildren();

    const people = visiblePeople();
    const index = new Map();
    for (const d of state.group.dias)
    {
        index.set(d.pessoa_id + '|' + d.data, d.estado);
    }
    // Each row shows its own person's holidays; the header shows every country among the people listed.
    const holidays = holidaysForCountries(countriesOf(people), state.year);
    const several = uniqueCountries(countriesOf(people)).length > 1;
    const today = todayIso();
    const dates = [];
    let date = firstOfMonth(state.year, state.allMonth);
    const month = date.slice(0, 7);
    while (date.slice(0, 7) === month)
    {
        dates.push(date);
        date = addDays(date, 1);
    }

    // Per-column classes shared by every row of that day.
    const columnClass = [];
    for (const d of dates)
    {
        const classes = [];
        const weekday = parseLocal(d).getDay();
        if (weekday === 0 || weekday === 6)
        {
            classes.push('weekend');
        }
        if (d < today)
        {
            classes.push('past');
        }
        if (d === today)
        {
            classes.push('today');
        }
        columnClass.push(classes.join(' '));
    }

    renderHolidayLegend(el.allLegendHolidays, countriesOf(people));
    grid.appendChild(buildAllHead(dates, columnClass, holidays, several));

    const body = document.createElement('tbody');
    if (people.length === 0)
    {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = dates.length + 1;
        cell.className = 'all-empty';
        cell.textContent = 'Nenhuma pessoa selecionada.';
        row.appendChild(cell);
        body.appendChild(row);
        grid.appendChild(body);
        return;
    }

    for (const person of people)
    {
        body.appendChild(buildAllRow(person, dates, columnClass, index, holidays));
    }
    grid.appendChild(body);
    grid.appendChild(buildAllFoot(people, dates, columnClass, index));
}


function buildAllHead(dates, columnClass, holidays, several)
{
    const head = document.createElement('thead');
    const row = document.createElement('tr');
    const corner = document.createElement('th');
    corner.className = 'name-col';
    corner.textContent = MONTH_LONG[state.allMonth] + ' ' + state.year;
    row.appendChild(corner);

    for (let i = 0; i < dates.length; i++)
    {
        const th = document.createElement('th');
        th.className = 'day-col ' + columnClass[i];
        const weekday = parseLocal(dates[i]).getDay();
        const letter = document.createElement('small');
        letter.textContent = WEEKDAYS[(weekday + 6) % 7];
        th.appendChild(letter);
        th.appendChild(document.createTextNode(String(Number(dates[i].slice(8)))));
        const list = holidays.get(dates[i]);
        if (list)
        {
            th.classList.add(allOptional(list) ? 'holiday-optional' : 'holiday');
            th.appendChild(makeFlags(list));
            th.title = holidayLines(list, several).join('\n');
        }
        row.appendChild(th);
    }
    head.appendChild(row);
    return head;
}


function buildAllRow(person, dates, columnClass, index, holidays)
{
    const row = document.createElement('tr');
    if (person.id === state.me)
    {
        row.className = 'me';
    }
    const name = document.createElement('th');
    name.className = 'name-col';
    name.scope = 'row';
    name.textContent = person.nome;
    row.appendChild(name);

    for (let i = 0; i < dates.length; i++)
    {
        const cell = document.createElement('td');
        cell.className = 'cell ' + columnClass[i];
        const own = ownHoliday(holidays.get(dates[i]), countryOf(person));
        if (own)
        {
            cell.classList.add(own.optional ? 'holiday-optional' : 'holiday');
            cell.title = person.nome + ' · ' + holidayName(own);
        }
        const estado = index.get(person.id + '|' + dates[i]);
        if (estado && state.allStates.has(estado))
        {
            cell.classList.add('s-' + estado);
            cell.title = person.nome + ' · ' + formatDate(dates[i]) + ' · ' + STATE_LABELS[estado];
            if (own)
            {
                cell.title += ' · ' + holidayName(own);
            }
        }
        row.appendChild(cell);
    }
    return row;
}


function ownHoliday(list, country)
{
    if (!list)
    {
        return null;
    }
    for (const holiday of list)
    {
        if (holiday.country === country)
        {
            return holiday;
        }
    }
    return null;
}


// Summary row: how many of the selected people can go (marcado or posso), independent of the state filter.
function buildAllFoot(people, dates, columnClass, index)
{
    const foot = document.createElement('tfoot');
    const row = document.createElement('tr');
    const label = document.createElement('th');
    label.className = 'name-col';
    label.scope = 'row';
    label.textContent = 'Podem';
    row.appendChild(label);

    for (let i = 0; i < dates.length; i++)
    {
        let count = 0;
        for (const person of people)
        {
            const estado = index.get(person.id + '|' + dates[i]);
            if (estado === 'marcado' || estado === 'posso')
            {
                count++;
            }
        }
        const cell = document.createElement('td');
        cell.className = 'sum ' + columnClass[i];
        if (count === people.length)
        {
            cell.classList.add('all-can');
            cell.textContent = '✓';
            cell.title = 'Todos os selecionados podem';
        }
        else if (count > 0)
        {
            cell.textContent = String(count);
            cell.title = count + ' de ' + people.length + ' podem';
        }
        row.appendChild(cell);
    }
    foot.appendChild(row);
    return foot;
}

// #endregion


// #region Definições

// Anyone logged in may change anyone's country (agreed with the group: low stakes, no admin role needed).
function renderSettings()
{
    const me = findPerson(state.me);
    el.settingsHint.hidden = Boolean(me);

    // The 60 s poll re-renders everything: rebuilding a select the user has open would close it under their finger.
    if (el.settingsPeople.contains(document.activeElement) && !state.saving)
    {
        return;
    }
    el.settingsPeople.replaceChildren();

    // Me first: changing my own company is the common case.
    const people = [];
    if (me)
    {
        people.push(me);
    }
    for (const person of state.group.pessoas)
    {
        if (person !== me)
        {
            people.push(person);
        }
    }

    for (const person of people)
    {
        el.settingsPeople.appendChild(buildSettingsRow(person, Boolean(me)));
    }
}


function buildSettingsRow(person, canEdit)
{
    const row = document.createElement('li');
    row.className = 'settings-row';
    if (person.id === state.me)
    {
        row.classList.add('me');
    }

    const country = countryOf(person);
    const label = document.createElement('label');
    label.htmlFor = 'country-' + person.id;
    label.appendChild(makeFlag(country, false));
    const name = document.createElement('span');
    name.className = 'settings-name';
    name.textContent = person.nome;
    label.appendChild(name);
    if (person.id === state.me)
    {
        const you = document.createElement('small');
        you.textContent = 'tu';
        label.appendChild(you);
    }
    row.appendChild(label);

    const select = document.createElement('select');
    select.id = 'country-' + person.id;
    select.disabled = !canEdit || state.saving;
    for (const option of COUNTRIES)
    {
        const item = document.createElement('option');
        item.value = option.code;
        item.textContent = option.name;
        item.selected = option.code === country;
        select.appendChild(item);
    }
    select.addEventListener('change', () =>
    {
        changeCountry(person, select.value);
    });
    row.appendChild(select);
    return row;
}


async function changeCountry(person, country)
{
    const previous = person.pais;
    person.pais = country;
    state.saving = true;
    render();
    try
    {
        await setCountry(code, state.me, state.password, person.id, country);
        showMessage('');
    }
    catch (error)
    {
        person.pais = previous;
        showMessage('Não foi possível guardar: ' + error.message);
        if (error.message.startsWith('Password errada'))
        {
            logout();
            openLogin(false);
        }
    }
    finally
    {
        state.saving = false;
        render();
        // The list was rebuilt (and disabled) while saving; keep keyboard users on the select they just changed.
        const select = document.getElementById('country-' + person.id);
        if (select)
        {
            select.focus();
        }
    }
}

// #endregion


// #region Drag selection

function paintSelection()
{
    let from = '';
    let to = '';
    if (state.drag)
    {
        from = state.drag.anchor < state.drag.current ? state.drag.anchor : state.drag.current;
        to = state.drag.anchor < state.drag.current ? state.drag.current : state.drag.anchor;
    }
    for (const cell of el.calendar.querySelectorAll('.day:not(.past)'))
    {
        const inside = state.drag !== null && cell.dataset.date >= from && cell.dataset.date <= to;
        cell.classList.toggle('selecting', inside);
        cell.classList.toggle('tap-start', cell.dataset.date === state.tapStart);
    }
}


function clearTapStart()
{
    if (!state.tapStart)
    {
        return;
    }
    state.tapStart = '';
    paintSelection();
    renderToolbar();
}


function dayAtPoint(x, y)
{
    const target = document.elementFromPoint(x, y);
    if (!target)
    {
        return null;
    }
    return target.closest('.day');
}


// Only the mouse drags. Touch and pen must stay free to scroll, so they select with two taps (onCalendarClick).
function onPointerDown(event)
{
    state.lastPointer = event.pointerType;
    if (event.pointerType !== 'mouse')
    {
        return;
    }
    if (state.view !== 'me')
    {
        return;
    }
    const cell = event.target.closest('.day');
    if (!cell || cell.classList.contains('past'))
    {
        return;
    }
    if (!state.me)
    {
        openLogin(false);
        return;
    }
    event.preventDefault();
    state.drag = { anchor: cell.dataset.date, current: cell.dataset.date };
    paintSelection();
}


function onPointerMove(event)
{
    if (!state.drag)
    {
        return;
    }
    const cell = dayAtPoint(event.clientX, event.clientY);
    if (!cell || cell.dataset.date === state.drag.current)
    {
        return;
    }
    state.drag.current = cell.dataset.date;
    paintSelection();
}


// The browser fires click only for a tap, never at the end of a scroll, which is what keeps scrolling safe.
function onCalendarClick(event)
{
    const cell = event.target.closest('.day');
    if (!cell || cell.classList.contains('past'))
    {
        return;
    }
    // In the group view any click or tap opens the day panel; there is nothing to mark there.
    if (state.view === 'group')
    {
        openDaySheet(cell.dataset.date);
        return;
    }
    if (state.lastPointer === 'mouse')
    {
        return;
    }
    if (!state.me)
    {
        openLogin(false);
        return;
    }

    const result = tapDay(state.tapStart, cell.dataset.date);
    state.tapStart = result.pending || '';
    paintSelection();
    renderToolbar();
    if (result.range)
    {
        applySelection(dateRange(result.range[0], result.range[1], todayIso(), MAX_SELECTION));
    }
}


function onPointerUp()
{
    if (!state.drag)
    {
        return;
    }
    const dates = dateRange(state.drag.anchor, state.drag.current, todayIso(), MAX_SELECTION);
    state.drag = null;
    applySelection(dates);
}

// #endregion


// #region Navigation

function pageFromHash()
{
    const name = location.hash.replace('#', '');
    if (PAGES.includes(name))
    {
        return name;
    }
    return PAGES[0];
}


function renderPage()
{
    el.pageCalendario.hidden = state.page !== 'calendario';
    el.pageMelhores.hidden = state.page !== 'melhores';
    el.pageTodos.hidden = state.page !== 'todos';
    el.pageDefinicoes.hidden = state.page !== 'definicoes';
    for (const link of document.querySelectorAll('.nav-link'))
    {
        const current = link.dataset.page === state.page;
        link.classList.toggle('current', current);
        if (current)
        {
            link.setAttribute('aria-current', 'page');
        }
        else
        {
            link.removeAttribute('aria-current');
        }
    }
}


function openDrawer()
{
    el.drawer.classList.add('open');
    el.drawer.setAttribute('aria-hidden', 'false');
    el.drawerBackdrop.hidden = false;
    el.menuOpen.setAttribute('aria-expanded', 'true');
    el.menuClose.focus();
}


function closeDrawer()
{
    el.drawer.classList.remove('open');
    el.drawer.setAttribute('aria-hidden', 'true');
    el.drawerBackdrop.hidden = true;
    el.menuOpen.setAttribute('aria-expanded', 'false');
}


// Phones show one month per screen, so open on today's month instead of a January that is already past.
function scrollToCurrentMonth(smooth)
{
    if (state.page !== 'calendario' || !window.matchMedia('(max-width: 760px)').matches)
    {
        return;
    }
    if (state.year !== new Date().getFullYear())
    {
        window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
        return;
    }
    const month = el.calendar.children[new Date().getMonth()];
    if (!month)
    {
        return;
    }
    const top = month.getBoundingClientRect().top + window.scrollY - el.top.offsetHeight - 12;
    window.scrollTo({ top: top, behavior: smooth ? 'smooth' : 'auto' });
}


// The link may be opened on another page, and a suggestion card already picks its own scroll target.
function openOnTodayOnce()
{
    if (state.openedOnToday || state.page !== 'calendario')
    {
        return;
    }
    state.openedOnToday = true;
    if (!state.scrollTo)
    {
        scrollToCurrentMonth(false);
    }
}


// Set by a suggestion card before it switches to the calendar page.
function scrollToPendingDate()
{
    if (!state.scrollTo || state.page !== 'calendario')
    {
        return;
    }
    const cell = el.calendar.querySelector('.day[data-date="' + state.scrollTo + '"]');
    state.scrollTo = '';
    if (cell)
    {
        cell.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

// #endregion


// #region Login

// cancellable: false on first entry (must pick someone), true when switching from an active session.
function openLogin(cancellable)
{
    if (el.loginDialog.open)
    {
        return;
    }
    state.loginChoice = '';
    el.loginPassword.value = '';
    el.loginError.hidden = true;
    el.loginCancel.hidden = !cancellable;
    renderLoginNames();
    el.loginDialog.showModal();
}


function renderLoginNames()
{
    el.loginNames.replaceChildren();
    for (const person of state.group.pessoas)
    {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'name-btn';
        button.setAttribute('role', 'radio');
        button.setAttribute('aria-checked', String(person.id === state.loginChoice));
        button.textContent = person.nome;
        button.addEventListener('click', () =>
        {
            state.loginChoice = person.id;
            renderLoginNames();
            el.loginPassword.focus();
        });
        el.loginNames.appendChild(button);
    }
}


function showLoginError(text)
{
    el.loginError.textContent = text;
    el.loginError.hidden = false;
}


async function onLoginSubmit(event)
{
    event.preventDefault();
    if (!state.loginChoice)
    {
        showLoginError('Escolhe o teu nome.');
        return;
    }
    const password = el.loginPassword.value;
    try
    {
        const ok = await login(code, state.loginChoice, password);
        if (!ok)
        {
            showLoginError('Password errada.');
            el.loginPassword.select();
            return;
        }
        saveSession(state.loginChoice, password);
        el.loginDialog.close();
        showMessage('');
        render();
    }
    catch (error)
    {
        showLoginError(error.message);
    }
}


async function onAddPerson(event)
{
    event.preventDefault();
    const name = el.addName.value.trim();
    if (!name)
    {
        return;
    }
    try
    {
        const id = await addPerson(code, name);
        saveSession(id, name);
        el.addName.value = '';
        el.loginDialog.close();
        showMessage('');
        await reload();
    }
    catch (error)
    {
        showLoginError(error.message);
    }
}

// #endregion


// #region Events

function bindEvents()
{
    el.calendar.addEventListener('pointerdown', onPointerDown);
    el.calendar.addEventListener('click', onCalendarClick);
    el.tapCancel.addEventListener('click', clearTapStart);
    el.daySheetClose.addEventListener('click', closeDaySheet);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', () =>
    {
        state.drag = null;
        paintSelection();
    });

    for (const button of document.querySelectorAll('.state-btn'))
    {
        button.addEventListener('click', () =>
        {
            state.active = button.dataset.state;
            clearTapStart();
            for (const other of document.querySelectorAll('.state-btn'))
            {
                other.setAttribute('aria-pressed', String(other === button));
            }
        });
    }

    for (const tab of document.querySelectorAll('.tab'))
    {
        tab.addEventListener('click', () =>
        {
            state.view = tab.dataset.view;
            state.tapStart = '';
            state.sheetDate = '';
            render();
        });
    }

    document.getElementById('all-prev').addEventListener('click', () =>
    {
        state.allMonth = (state.allMonth + 11) % 12;
        renderAll();
    });
    document.getElementById('all-next').addEventListener('click', () =>
    {
        state.allMonth = (state.allMonth + 1) % 12;
        renderAll();
    });
    document.getElementById('all-people-all').addEventListener('click', () =>
    {
        state.allHiddenPeople.clear();
        renderAll();
    });
    el.allFiltersToggle.addEventListener('click', () =>
    {
        el.allFilters.classList.toggle('open');
        renderAllFiltersToggle();
    });
    document.getElementById('all-people-none').addEventListener('click', () =>
    {
        for (const person of state.group.pessoas)
        {
            state.allHiddenPeople.add(person.id);
        }
        renderAll();
    });

    el.menuOpen.addEventListener('click', openDrawer);
    el.menuClose.addEventListener('click', closeDrawer);
    el.drawerBackdrop.addEventListener('click', closeDrawer);
    for (const link of document.querySelectorAll('.nav-link'))
    {
        link.addEventListener('click', closeDrawer);
    }
    el.drawerSwitch.addEventListener('click', () =>
    {
        closeDrawer();
        openLogin(Boolean(state.me));
    });
    document.addEventListener('keydown', (event) =>
    {
        if (event.key !== 'Escape')
        {
            return;
        }
        if (el.drawer.classList.contains('open'))
        {
            closeDrawer();
            return;
        }
        closeDaySheet();
    });
    window.addEventListener('hashchange', () =>
    {
        state.page = pageFromHash();
        state.tapStart = '';
        state.sheetDate = '';
        render();
        window.scrollTo(0, 0);
        openOnTodayOnce();
        scrollToPendingDate();
    });

    el.switchPerson.addEventListener('click', () =>
    {
        openLogin(Boolean(state.me));
    });
    el.loginForm.addEventListener('submit', onLoginSubmit);
    el.addForm.addEventListener('submit', onAddPerson);
    el.loginCancel.addEventListener('click', () =>
    {
        el.loginDialog.close();
    });
    // Escape must not dismiss the dialog while nobody is logged in.
    el.loginDialog.addEventListener('cancel', (event) =>
    {
        if (!state.me)
        {
            event.preventDefault();
        }
    });

    setInterval(() =>
    {
        if (!state.drag && !state.saving && document.visibilityState === 'visible')
        {
            reload();
        }
    }, POLL_MS);
}

// #endregion


function init()
{
    el.demoBadge.hidden = !isDemo();
    bindEvents();

    if (!code)
    {
        showMessage('Falta o código do grupo no link (…/?g=CODIGO). Pede o link a quem criou o grupo.');
        render();
        return;
    }
    reload();
}

init();
