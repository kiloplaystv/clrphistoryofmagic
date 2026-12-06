'use strict';

const units = window.units;
const lessons = window.lessons;
const lessonsById = new Map(lessons.map(lesson => [lesson.id, lesson]));
const search = document.querySelector('#search');
const unitsList = document.querySelector('#units-list');
const pane = document.querySelector('#lesson-pane');
const status = document.querySelector('#status');
const favoriteFilter = document.querySelector('#favorites');
const untaughtFilter = document.querySelector('#untaught');
const storageKey = 'hogwarts-historical-curriculum-progress';

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return new Map(Object.entries(saved ?? {}));
  } catch {
    return new Map();
  }
}

const progress = loadProgress();

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function link(className, label, destination) {
  const node = element('a', className, label);
  node.href = '#' + destination;
  return node;
}

function button(label, pressed, onClick) {
  const node = element('button', '', label);
  node.type = 'button';
  node.setAttribute('aria-pressed', pressed);
  node.addEventListener('click', onClick);
  return node;
}

function pressState(control) {
  return control.getAttribute('aria-pressed') === 'true';
}

function normalize(text) {
  return text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

const searchText = new Map(lessons.map(lesson => {
  const unit = units.find(unit => unit.number === lesson.unit);
  const questions = [...lesson.discussion.map(([question]) => question), lesson.house[0]];
  const searchableText = [lesson.id, lesson.title, unit.title, ...lesson.script, ...questions];
  return [lesson.id, normalize(searchableText.join(' '))];
}));

function matches(lesson, terms) {
  const state = progress.get(lesson.id);
  return (!pressState(favoriteFilter) || state?.favorite)
    && (!pressState(untaughtFilter) || !state?.taught)
    && terms.every(term => searchText.get(lesson.id).includes(term));
}

function updateProgress() {
  const taught = lessons.filter(lesson => progress.get(lesson.id)?.taught).length;
  document.querySelector('#progress').textContent = `${taught} / ${lessons.length} taught`;
}

function renderUnits(selected, results) {
  unitsList.replaceChildren();
  for (const unit of units) {
    const count = results.filter(lesson => lesson.unit === unit.number).length;
    const item = element('li');
    const unitLink = link('unit-link', '', 'unit-' + unit.number);
    if (selected.number === unit.number) unitLink.setAttribute('aria-current', 'true');
    unitLink.append(
      element('span', 'unit-number', 'Unit ' + unit.number),
      element('span', 'unit-title', unit.title),
      element('span', 'unit-count', count + (count === 1 ? ' lesson' : ' lessons'))
    );
    item.append(unitLink);
    unitsList.append(item);
  }
}

function renderMenu(unit, results, filtering) {
  const menu = element('div', 'lesson-menu');
  menu.append(element('div', 'unit-number', 'Unit ' + unit.number));
  const heading = element('h2', '', unit.title);
  heading.tabIndex = -1;
  menu.append(heading);

  const displayed = results.filter(lesson => lesson.unit === unit.number);
  if (!displayed.length) {
    menu.append(element('p', 'empty', 'No lessons in this unit match your search or filters.'));
  }

  const list = element('ul', 'lesson-list');
  for (const lesson of displayed) {
    const item = element('li');
    const entry = link('lesson-link', '', 'lesson-' + lesson.id);
    const state = progress.get(lesson.id);
    const labels = [state?.favorite && 'Favorite', state?.taught && 'Taught'].filter(Boolean);
    entry.append(
      element('span', 'lesson-number', lesson.id),
      element('span', 'lesson-title', lesson.title),
      element('span', 'lesson-state', labels.join(' · '))
    );
    item.append(entry);
    list.append(item);
  }
  menu.append(list);
  pane.replaceChildren(menu);
  if (filtering) {
    status.textContent = `${displayed.length} matches in Unit ${unit.number}, ${results.length} across all units.`;
  }
}

function answerDisclosure(label, answer) {
  const disclosure = element('details');
  disclosure.append(element('summary', '', label), element('p', '', answer));
  return disclosure;
}

function section(title, id) {
  const part = element('section');
  part.id = id;
  part.append(element('h3', '', title));
  return part;
}

function renderLesson(unit, lesson) {
  const header = element('header', 'lesson-header');
  const heading = element('h2', '', lesson.title);
  heading.tabIndex = -1;
  header.append(link('back', '‹ ' + unit.title, 'unit-' + unit.number),
    element('div', 'lesson-number', 'Lesson ' + lesson.id), heading);

  const actions = element('div', 'lesson-actions');
  const state = progress.get(lesson.id) ?? {};
  for (const [key, inactive, active] of [
    ['favorite', 'Favorite', 'Favorited'],
    ['taught', 'Mark as taught', 'Marked as taught']
  ]) {
    const control = button(state[key] ? active : inactive, Boolean(state[key]), () => {
      state[key] = !state[key];
      progress.set(lesson.id, state);
      control.setAttribute('aria-pressed', state[key]);
      control.textContent = state[key] ? active : inactive;
      updateProgress();
      try {
        localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(progress)));
      } catch {
        status.textContent = 'Changes will last until this page is closed or refreshed.';
      }
    });
    actions.append(control);
  }

  const jumps = element('nav', 'jumps');
  jumps.setAttribute('aria-label', 'Lesson sections');
  for (const [name, id] of [
    ['Teaching script', 'teaching-script'],
    ['Discussion', 'discussion'],
    ['House point question', 'house-point']
  ]) {
    const jump = link('', name, id);
    jump.addEventListener('click', event => {
      event.preventDefault();
      const target = document.querySelector('#' + id + ' h3');
      target.tabIndex = -1;
      target.focus();
      target.scrollIntoView({block: 'start'});
    });
    jumps.append(jump);
  }
  header.append(actions, jumps);

  const paper = element('article', 'paper');
  const script = section('Teaching script', 'teaching-script');
  for (const paragraph of lesson.script) script.append(element('p', '', paragraph));

  const discussion = section('Discussion', 'discussion');
  for (const [question, answer] of lesson.discussion) {
    discussion.append(element('p', 'prompt', question), answerDisclosure('Reveal discussion notes', answer));
  }

  const house = section('House point question', 'house-point');
  house.append(element('p', 'prompt', lesson.house[0]), answerDisclosure('Reveal answer', lesson.house[1]));
  paper.append(script, discussion, house);

  const footer = element('nav', 'lesson-footer');
  footer.setAttribute('aria-label', 'Lessons in this unit');
  const neighbors = lessons.filter(candidate => candidate.unit === unit.number);
  const position = neighbors.indexOf(lesson);
  if (position > 0) footer.append(link('action', '‹ Previous lesson', 'lesson-' + neighbors[position - 1].id));
  if (position < neighbors.length - 1) footer.append(link('action', 'Next lesson ›', 'lesson-' + neighbors[position + 1].id));
  pane.replaceChildren(header, paper, footer);
}

let activeUnit = units[0];
let activeLesson;

function readRoute() {
  const route = location.hash.slice(1);
  if (route.startsWith('lesson-')) {
    activeLesson = lessonsById.get(route.slice(7));
    activeUnit = units.find(unit => unit.number === activeLesson?.unit) ?? units[0];
  } else if (route.startsWith('unit-') || !route) {
    activeLesson = undefined;
    activeUnit = units.find(unit => String(unit.number) === route.slice(5)) ?? units[0];
  }
}

function focusPane() {
  pane.querySelector('h2').focus({preventScroll: true});
  pane.scrollIntoView({block: 'start'});
}

function render({fromFilter = false, focusHeading = false} = {}) {
  const terms = normalize(search.value).trim().split(/\s+/).filter(Boolean);
  const filtering = Boolean(terms.length || pressState(favoriteFilter) || pressState(untaughtFilter));
  const results = lessons.filter(lesson => matches(lesson, terms));
  if (fromFilter) {
    const targetUnit = results.some(lesson => lesson.unit === activeUnit.number)
      ? activeUnit.number
      : (results[0]?.unit ?? activeUnit.number);
    activeUnit = units.find(unit => unit.number === targetUnit);
    activeLesson = undefined;
    history.replaceState(null, '', '#unit-' + activeUnit.number);
  }
  renderUnits(activeUnit, results);
  updateProgress();
  if (activeLesson) renderLesson(activeUnit, activeLesson);
  else renderMenu(activeUnit, results, filtering);
  if (focusHeading) focusPane();
}

search.addEventListener('input', () => render({fromFilter: true}));
for (const filter of [favoriteFilter, untaughtFilter]) {
  filter.addEventListener('click', () => {
    filter.setAttribute('aria-pressed', !pressState(filter));
    render({fromFilter: true});
  });
}
unitsList.addEventListener('click', event => {
  const unitLink = event.target.closest('.unit-link');
  if (unitLink && unitLink.hash === location.hash && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    focusPane();
  }
});
window.addEventListener('hashchange', () => {
  if (/^#(?:unit-|lesson-)|^$/.test(location.hash)) {
    readRoute();
    render({focusHeading: true});
  }
});
readRoute();
render();
if (activeLesson) requestAnimationFrame(focusPane);
