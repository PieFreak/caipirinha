// The store, run against a stand-in for the phone's storage.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
};

let store;
before(async () => { store = await import('../src/store.js'); });

test('damaged data is repaired, never a failure to open', () => {
  const repair = store.repairForTest;
  const damaged = repair({ words: null, own: [], sessions: 'x', settings: { perDay: '5', share: 33, modes: ['fly'], length: -2 } });
  assert.deepEqual(damaged.words, {});
  assert.deepEqual(damaged.own, {});
  assert.deepEqual(damaged.sessions, []);
  assert.equal(damaged.settings.perDay, 5);
  assert.equal(damaged.settings.share, 25, 'an unknown share takes the default');
  assert.deepEqual(damaged.settings.modes, ['choose', 'type', 'listen', 'order']);
  assert.equal(damaged.settings.length, 10);
  assert.equal(damaged.settings.font, 'lexend', 'Lexend unless chosen otherwise');
  assert.equal(repair({ settings: { font: 'standard' } }).settings.font, 'standard');
  assert.equal(repair({ settings: { font: 'dyslexic' } }).settings.font, 'lexend', 'OpenDyslexic from before becomes Lexend');
  assert.equal(repair({ settings: { length: -2 } }).settings.share, 200, '"All ×2" from before is 200%');
  assert.equal(repair({ settings: { mode: 'type' } }).settings.modes.join(), 'type', 'one mode from before');
  const words = repair({ words: { olá: { n: '3', s: 7, hist: '10x1' }, '': { n: 1 } } }).words;
  assert.deepEqual(Object.keys(words), ['olá']);
  assert.equal(words['olá'].n, 0);
  assert.equal(words['olá'].s, 1);
  assert.equal(words['olá'].hist, '101');
  assert.deepEqual(repair({ own: { a: { pt: '   ', en: 'x' }, b: { pt: 'saudade', en: '' }, c: { pt: 'cafuné', en: 'caress' } } }).own.cafuné.en, 'caress');
  assert.equal(Object.keys(repair({ own: { a: { pt: '   ', en: 'x' } } }).own).length, 0, 'a blank word is left out');
  assert.equal(repair(null).settings.perDay, 5);
  assert.equal(repair('nonsense').v, 1);
});

test('a word the content no longer has stays in the library', () => {
  const repaired = store.repairForTest({ words: { 'palavra antiga': { n: 2, s: 0.4, t: ['palavra antiga', 'old word'] } } });
  assert.deepEqual(repaired.words['palavra antiga'].t, ['palavra antiga', 'old word']);
});

test('adding a word: blanks refused, any form of an existing word found, no duplicates', () => {
  store.resetAll();
  assert.ok(store.addOwn({ pt: '   ', en: 'nothing' }).error);
  assert.equal(store.findId('obrigada'), 'obrigado');
  const taken = store.addOwn({ pt: 'obrigada', en: 'thanks' });
  assert.deepEqual(taken, { id: 'obrigado', existing: true }, 'the second form adds the word that has it');
  assert.ok(store.addOwn({ pt: 'Obrigado!', en: 'thanks' }).error, 'and not twice');
  assert.ok(store.addOwn({ pt: 'cafuné', en: '' }).error, 'a new word needs its meaning');
  assert.equal(store.addOwn({ pt: 'cafuné', en: 'a caress in the hair' }).id, 'cafuné');
  assert.equal(store.librarySize.value, 2);
});

test('a word the learner added can be changed, and keeps its history', () => {
  store.resetAll();
  store.addOwn({ pt: 'cafune', en: 'caress' });
  store.record('cafune', true);
  assert.equal(store.editOwn('cafune', { pt: 'cafuné', en: 'a caress in the hair', note: '' }).id, 'cafuné');
  assert.equal(store.state.words['cafuné'].n, 1);
  assert.equal(store.state.words.cafune, undefined);
  assert.equal(store.getItem('cafuné').en, 'a caress in the hair');
  assert.ok(store.editOwn('cafuné', { pt: 'olá', en: 'hello' }).error, 'not onto a word the app has');
  assert.ok(store.editOwn('olá', { pt: 'oi', en: 'hi' }).error, 'only own words');
});

test('"I know this" puts a word at 100%, and on Today it brings another new word', () => {
  store.resetAll();
  store.ensureDaily();
  const [first] = store.state.daily.ids;
  const undo = store.knowToday(first);
  assert.equal(store.scoreOf(first), 1);
  assert.equal(store.state.daily.ids.includes(first), false);
  assert.equal(store.state.daily.ids.length, 5, 'another word took its place');
  assert.equal(new Set(store.state.daily.ids).size, 5, 'and it is not one already offered');
  assert.equal(store.librarySize.value, 1, 'only the known word joined the library');
  undo();
  assert.equal(store.state.daily.ids[0], first);
  assert.equal(store.scoreOf(first), null, 'undone');
  assert.equal(store.librarySize.value, 0);
  assert.equal(store.state.days[store.dayKey()].added, 0);
});

test("the day's new words join the library when practised, and come again until they are", () => {
  store.resetAll();
  store.ensureDaily();
  const first = store.state.daily.ids.slice();
  assert.equal(first.length, 5);
  assert.equal(store.librarySize.value, 0, 'offered, not added');
  // A week without practice: the same five words each day, and an empty library.
  for (let day = 0; day < 7; day++) {
    store.state.daily.date = '2000-01-01';
    store.ensureDaily();
    assert.deepEqual(store.state.daily.ids, first);
  }
  assert.equal(store.librarySize.value, 0);
  // One is practised: it joins, and the next day brings one new word in its place.
  store.record(first[0], true);
  assert.equal(store.librarySize.value, 1);
  assert.equal(store.state.words[first[0]].src, 'daily');
  store.state.daily.date = '2000-01-01';
  store.ensureDaily();
  assert.deepEqual(store.state.daily.ids.slice(0, 4), first.slice(1), 'the four not practised come again');
  assert.equal(store.state.daily.ids.length, 5);
  assert.equal(store.state.daily.ids.includes(first[0]), false);
  // "5 more" gives words not offered yet, and adds none to the library either.
  assert.equal(store.moreToday(), 5);
  assert.equal(new Set(store.state.daily.ids).size, 10);
  assert.equal(store.librarySize.value, 1);
  assert.equal(store.state.days[store.dayKey()].added, 1);
  assert.equal(store.getSet('today').ids.length, 10, 'all of them can be practised');
});

test('words that arrived before this rule and were never practised leave the library', () => {
  const then = new Date(2026, 10, 30, 12).getTime();
  const key = store.dayKey(new Date(then));
  const repaired = store.repairForTest({
    words: {
      olá: { src: 'daily', added: then, n: 0 },
      oi: { src: 'daily', added: then, n: 2, ok: 1, bad: 1, s: 0.1, last: then },
      'bom dia': { src: 'daily', added: then, n: 0, s: 1, known: then },
      'boa tarde': { src: 'own', added: then, n: 0 },
      'boa noite': { added: then, n: 0 },
    },
    daily: { date: key, ids: ['olá', 'oi'] },
    days: { [key]: { n: 2, ok: 1, added: 5 } },
  });
  const idle = store.repairForTest({ words: { olá: { src: 'daily', added: then, n: 0 } }, days: { [key]: { n: 0, ok: 0, added: 1 } } });
  assert.deepEqual(idle.days, {}, 'a day on which nothing else happened leaves the log');
  assert.deepEqual(Object.keys(repaired.words).sort(), ['boa noite', 'boa tarde', 'bom dia', 'oi'],
    'practised, marked as known, added by hand, or of unknown origin: all stay');
  assert.equal(repaired.days[key].added, 4, 'the day it arrived no longer counts it');
  assert.deepEqual(repaired.daily.ids, ['olá', 'oi'], 'it is still offered as a new word');
  assert.deepEqual(store.repairForTest(repaired).words, repaired.words, 'a second pass changes nothing');
});

test('words ticked in the library make a set of their own, kept on the phone', async () => {
  const { buildSession } = await import('../src/lib/session.js');
  store.resetAll();
  for (const id of ['olá', 'oi', 'bom dia', 'boa tarde']) store.record(id, true);
  store.togglePicked('oi');
  store.togglePicked('olá');
  store.togglePicked('olá');
  store.pickAll(['bom dia', 'oi']);
  const set = store.getSet('lib:picked');
  assert.deepEqual(set.ids, ['oi', 'bom dia'], 'ticked twice is unticked; a word is never there twice');
  assert.equal(set.ordered, false, 'asked in any order');
  const session = buildSession('lib:picked', { modes: ['choose', 'type'], dir: 'both', length: 0 });
  assert.deepEqual(session.queue.map((question) => question.id).sort(), ['bom dia', 'oi'], 'a session asks just those');
  assert.equal(session.title, 'Words I picked');
  const reloaded = store.repairForTest(JSON.parse(store.exportData()).state);
  assert.deepEqual(reloaded.picked, ['oi', 'bom dia'], 'in a backup, and after the app is opened again');
  assert.deepEqual(store.repairForTest({ picked: ['a', 'a', 7, ''] }).picked, ['a']);
  assert.deepEqual(store.repairForTest({ picked: 'x' }).picked, []);
  store.removeWord('oi');
  assert.deepEqual(store.pickedIds.value, ['bom dia'], 'a word taken out of the library is no longer picked');
  store.clearPicked();
  assert.equal(store.getSet('lib:picked').ids.length, 0);
});

test('the daily review takes the weakest and the longest unseen, at most 20, none seen today', () => {
  store.resetAll();
  for (const id of ['olá', 'oi', 'bom dia', 'boa tarde']) store.record(id, true);
  store.record('oi', false);
  assert.equal(store.getSet('lib:review').ids.length, 0, 'all practised today: nothing to review');
  for (const id of ['olá', 'oi', 'bom dia', 'boa tarde']) store.state.words[id].last -= 2 * 86400000;
  const set = store.getSet('lib:review');
  assert.equal(set.ids[0], 'oi', 'the weakest first');
  assert.equal(set.ids.length, 4);
  assert.equal(store.getSet('lib:review').ids.length <= store.REVIEW_SIZE, true);
});

test('"Weakest words" is every practised word, the least known today first', () => {
  store.resetAll();
  store.addOwn({ pt: 'cafuné', en: 'caress' });                  // in the library, never practised
  store.record('olá', true);                                     // 10%, never wrong
  for (let i = 0; i < 5; i++) store.record('oi', true);
  store.record('oi', false);                                     // 35%, one mistake
  for (let i = 0; i < 3; i++) store.record('bom dia', true);     // 30%, never wrong
  for (const ok of [true, false, true]) store.record('boa noite', ok);  // 10%, one mistake
  store.markKnown('boa tarde');                                  // 100%
  const set = store.getSet('lib:weak');
  assert.equal(set.title, 'Weakest words');
  assert.deepEqual(set.ids, ['boa noite', 'olá', 'bom dia', 'oi', 'boa tarde'],
    'by score, never wrong or not; a tie goes to the one answered wrong more; never practised is not in it');
  assert.equal(set.ordered, true, 'a share of it is its weakest part');
  // A word left alone fades by 2% a week: what counts is where it stands today.
  store.state.words.oi.last -= 15 * 7 * 86400000;
  assert.equal(Math.round(store.scoreOf('oi') * 100), 5);
  assert.equal(store.getSet('lib:weak').ids[0], 'oi');
});

test('restoring a backup can be undone', () => {
  store.resetAll();
  store.addOwn({ pt: 'cafuné', en: 'caress' });
  const backup = store.exportData();
  store.resetAll();
  store.addOwn({ pt: 'saudade', en: 'longing' });
  const read = store.readBackup(backup);
  assert.equal(read.words, 1);
  store.applyBackup(read.state);
  assert.ok(store.getItem('cafuné'));
  assert.equal(store.undoRestore(), true);
  assert.ok(store.state.words.saudade);
  assert.ok(store.readBackup('{"app":"caipirinha","state":{"words":null}}').error, 'words: null is refused');
  assert.ok(store.readBackup('not json').error);
});

test('a day of 0 or "5" new words cannot add the whole content', () => {
  store.resetAll();
  store.state.settings.perDay = 0;
  store.state.daily.date = '';
  store.ensureDaily();
  assert.equal(store.state.daily.ids.length, 0);
});
