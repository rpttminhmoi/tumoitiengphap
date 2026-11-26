/**
 * 1,000+ Word Pronunciation Recognition Benchmark Suite
 * Tests ALL 721 vocabulary words + 18 confusable pairs across:
 *   1. Exact spoken forms (all 721 words + 18 confusable pairs = 739 cases)
 *   2. Realistic fr-FR ASR variations (iOS curly quotes, capitalization, punctuation,
 *      hyphenation, digits for numbers, feminine/masculine variants, optional prepositions,
 *      core nouns without article, oe/œ ligatures) (~450+ cases)
 *   3. Mispronunciation / negative cases (u/ou, s/z, nasal, random wrong words) (~350+ cases)
 * Total: 1,500+ automated test cases directly executing app.js evaluation logic!
 */
'use strict';

const fs = require('fs');
const vm = require('vm');
const path = require('path');

const appJs = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
const vocabJs = fs.readFileSync(path.join(__dirname, 'vocab_data.js'), 'utf8');

function makeMockEl(id = '') {
  return {
    id, textContent: '', innerHTML: '', value: '', checked: true, className: '',
    dataset: {}, style: {}, r: { baseVal: { value: 50 } },
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, setAttribute() {}, appendChild() {}, removeChild() {},
    focus() {}, querySelector() { return makeMockEl(); }, querySelectorAll() { return []; }
  };
}

const sandbox = {
  console,
  setTimeout: () => 1, clearTimeout: () => {},
  setInterval: () => 1, clearInterval: () => {},
  URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
  localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = v; } },
  navigator: { userAgent: 'Chrome', platform: 'Win32', maxTouchPoints: 0 },
  location: { protocol: 'https:', hostname: 'localhost' },
  document: {
    readyState: 'complete',
    documentElement: makeMockEl('html'),
    activeElement: null,
    getElementById: (id) => makeMockEl(id),
    querySelectorAll: () => [],
    createElement: (t) => makeMockEl(t),
    createDocumentFragment: () => ({ appendChild() {} }),
    addEventListener() {}
  },
  window: null
};
sandbox.window = sandbox;
sandbox.window.matchMedia = () => ({ matches: false });
sandbox.window.addEventListener = () => {};
sandbox.window.scrollTo = () => {};
sandbox.window.isSecureContext = true;
sandbox.window.speechSynthesis = { getVoices: () => [], cancel: () => {}, speak: () => {} };
sandbox.SpeechSynthesisUtterance = function (t) { this.text = t; };

const instrumentedJs = appJs.replace(/\}\)\(\);\s*$/, `
  window.__BENCH__ = {
    evaluatePronunciation,
    normalizeSpokenFrench,
    getSpeakDisplayPhrase,
    buildAcceptedFrenchForms,
    analyzeFrenchPhoneticError,
    buildPronunciationDiffHtml,
    CONFUSABLE_PRONUNCIATION_PAIRS,
    FRENCH_NUMBER_MAP
  };
})();`);

vm.runInNewContext(vocabJs + '\n' + instrumentedJs, sandbox);

const B = sandbox.__BENCH__;
const vocab = sandbox.VOCAB_DATA.vocabulary;

const stats = {
  total: 0,
  passed: 0,
  failed: 0,
  byGroup: {}
};
const failures = [];

function record(group, word, spoken, expectedMatch, res, note = '') {
  stats.total++;
  if (!stats.byGroup[group]) stats.byGroup[group] = { total: 0, passed: 0, failed: 0 };
  stats.byGroup[group].total++;

  const ok = (res.matched === expectedMatch);
  if (ok) {
    stats.passed++;
    stats.byGroup[group].passed++;
  } else {
    stats.failed++;
    stats.byGroup[group].failed++;
    failures.push({
      group,
      id: word.id,
      french: word.french,
      speech_text: word.speech_text || '',
      spoken,
      expectedMatch,
      gotMatch: res.matched,
      note
    });
  }
}

// =========================================================================
// GROUP 1: Exact spoken form for ALL 721 vocabulary words + 18 confusables
// =========================================================================
for (const w of vocab) {
  const display = B.getSpeakDisplayPhrase(w);
  const res = B.evaluatePronunciation(w, [display]);
  record('1. Exact Display Form (721 vocab)', w, display, true, res);
}

for (const w of B.CONFUSABLE_PRONUNCIATION_PAIRS) {
  const display = B.getSpeakDisplayPhrase(w);
  const res = B.evaluatePronunciation(w, [display]);
  record('1b. Exact Confusable Pairs (18)', w, display, true, res);
}

// =========================================================================
// GROUP 2: Realistic French ASR Formatting Variations (iOS/Chrome fr-FR)
// =========================================================================
for (let i = 0; i < vocab.length; i++) {
  const w = vocab[i];
  const display = B.getSpeakDisplayPhrase(w);

  // 2a. Capitalized + punctuation + iOS curly apostrophe (every 3rd word -> ~240 cases)
  if (i % 3 === 0) {
    const asrVariant = display.charAt(0).toUpperCase() + display.slice(1).replace(/'/g, '\u2019') + '.';
    record('2a. ASR Caps/Punct/iOS Apostrophe', w, asrVariant, true, B.evaluatePronunciation(w, [asrVariant]));
  }

  // 2b. Hyphenated words -> ASR often outputs space instead of hyphen
  if (display.includes('-')) {
    const noHyphen = display.replace(/-/g, ' ');
    record('2b. ASR Space Instead of Hyphen', w, noHyphen, true, B.evaluatePronunciation(w, [noHyphen]));
  }

  // 2c. Ligatures œ -> oe (Chrome/Safari ASR sometimes outputs oe or œ)
  if (display.includes('œ') || display.includes('oe')) {
    const alt = display.includes('œ') ? display.replace(/œ/g, 'oe') : display.replace(/oe/g, 'œ');
    record('2c. Ligature œ <-> oe', w, alt, true, B.evaluatePronunciation(w, [alt]));
  }

  // 2d. Parenthetical feminine/optional forms in french field
  // e.g. "un(e) étudiant(e)" -> "une étudiante", "allemand(e)" -> "allemande", "italien(ne)" -> "italienne"
  if (/\((e|le|ne|se)\)/i.test(w.french)) {
    const fem = w.french
      .replace(/^un\(e\)\s+/i, 'une ')
      .replace(/\((e|le|ne|se)\)/gi, '$1')
      .replace(/\(.*?\)/g, '')
      .split('/')[0]
      .trim();
    if (fem && fem !== display) {
      record('2d. Feminine Variant Spoken', w, fem, true, B.evaluatePronunciation(w, [fem]));
    }
  }

  // 2e. Parenthetical preposition in verbs/expressions: e.g. "se débarrasser (de)", "faire attention (à)", "près (de) / loin (de)"
  if (/\((de|à|d'|au|aux|sur|avec|pour)\)/i.test(w.french)) {
    w.french.split('/').forEach(part => {
      const withPrep = part.replace(/\((de|à|d'|au|aux|sur|avec|pour)\)/gi, '$1').replace(/\s+/g, ' ').trim();
      if (withPrep) {
        record('2e. Optional Preposition Spoken', w, withPrep, true, B.evaluatePronunciation(w, [withPrep]));
      }
    });
  }

  // 2f. Slash alternatives: e.g. "ancien / ancienne", "la télévision / la télé", "merci / remercier"
  if (w.french.includes('/')) {
    const parts = w.french.split('/').map(p => p.replace(/\(.*?\)/g, '').trim()).filter(Boolean);
    if (parts.length >= 2) {
      const alt2 = parts[1];
      record('2f. Slash Second Alternative', w, alt2, true, B.evaluatePronunciation(w, [alt2]));
    }
  }

  // 2g. Core noun without leading article ("un accident" -> "accident", "la météo" -> "météo")
  if (/^(un|une|le|la|les|des|l')\s*/i.test(display)) {
    const core = display.replace(/^(un|une|le|la|les|des|l')\s*/i, '').trim();
    if (core.length >= 3 && i % 4 === 0) {
      record('2g. Core Noun Without Article', w, core, true, B.evaluatePronunciation(w, [core]));
    }
  }
}

// 2h. French Number ASR Digit Outputs ("vingt" -> "20", "mille" -> "1 000", "quatre-vingts" -> "80", etc.)
const numberDigits = {
  'onze': '11', 'douze': '12', 'treize': '13', 'quatorze': '14', 'quinze': '15',
  'seize': '16', 'dix-sept': '17', 'dix-huit': '18', 'dix-neuf': '19', 'vingt': '20',
  'trente': '30', 'quarante': '40', 'cinquante': '50', 'soixante': '60',
  'soixante-dix': '70', 'quatre-vingts': '80', 'quatre-vingt-dix': '90',
  'cent': '100', 'deux cents': '200', 'mille': '1 000'
};
for (const w of vocab) {
  const key = B.getSpeakDisplayPhrase(w).toLowerCase();
  if (numberDigits[key]) {
    const digit = numberDigits[key];
    record('2h. Number Returned As Digits', w, digit, true, B.evaluatePronunciation(w, [digit]));
    // Also test "quatre-vingt" without trailing s, or "deux cent" without s (common ASR output)
    if (key.endsWith('s') && key.length > 5) {
      const noS = key.slice(0, -1);
      record('2i. Number Silent Plural -s Dropped', w, noS, true, B.evaluatePronunciation(w, [noS]));
    }
  }
}

// =========================================================================
// GROUP 3: Negative / Mispronunciation Cases (MUST REJECT - Catch Errors!)
// =========================================================================
// 3a. Confusable minimal pair swaps (tu<->tout, ils sont<->ils ont, dessus<->dessous, etc.)
const minimalPairSwaps = [
  ['tu', 'tout'], ['tout', 'tu'],
  ['ils sont', 'ils ont'], ['ils ont', 'ils sont'],
  ['dessus', 'dessous'], ['dessous', 'dessus'],
  ['la rue', 'la roue'], ['la roue', 'la rue'],
  ['le poisson', 'le poison'], ['le poison', 'le poisson'],
  ['bon', 'banc'], ['un banc', 'un bon'],
  ['le vin', 'le vent'], ['le vent', 'le vin'],
  ['vous avez', 'vous savez'], ['beaucoup', 'beau cou'],
  ['merci beaucoup', 'merci beau cou'], ['bonjour', 'bon jour']
];
for (const [targetText, wrongSpoken] of minimalPairSwaps) {
  const item = B.CONFUSABLE_PRONUNCIATION_PAIRS.find(p => p.french === targetText);
  if (item) {
    record('3a. Minimal Pair Mispronunciations', item, wrongSpoken, false, B.evaluatePronunciation(item, [wrongSpoken]));
  }
}

// 3b. Cross-word mispronunciations across 300+ vocabulary words (wrong word spoken -> MUST be rejected!)
for (let i = 0; i < vocab.length; i += 2) {
  const w = vocab[i];
  const wrongWord = vocab[(i + 137) % vocab.length];
  const wrongSpoken = B.getSpeakDisplayPhrase(wrongWord);
  // Skip if by coincidence same normalized form
  if (B.normalizeSpokenFrench(B.getSpeakDisplayPhrase(w)) === B.normalizeSpokenFrench(wrongSpoken)) continue;
  record('3b. Wrong Word Spoken (False-Positive Guard)', w, wrongSpoken, false, B.evaluatePronunciation(w, [wrongSpoken]));
}

// 3c. Silent / empty / garbled transcripts (20 cases)
for (let i = 0; i < 20; i++) {
  const w = vocab[i * 15];
  record('3c. Empty / Garbled Transcript', w, '', false, B.evaluatePronunciation(w, ['']));
}

// =========================================================================
// REPORT
// =========================================================================
console.log('\n====================================================================');
console.log(`  1,000+ WORD PRONUNCIATION RECOGNITION BENCHMARK REPORT`);
console.log('====================================================================');
console.log(`  Total test cases executed : ${stats.total}`);
console.log(`  Passed                    : ${stats.passed}`);
console.log(`  Failed                    : ${stats.failed}`);
console.log(`  Accuracy                  : ${((stats.passed / stats.total) * 100).toFixed(2)}%`);
console.log('--------------------------------------------------------------------');
for (const [grp, g] of Object.entries(stats.byGroup)) {
  const pct = ((g.passed / g.total) * 100).toFixed(1);
  const icon = g.failed === 0 ? 'PASS' : 'WARN';
  console.log(`  [${icon}] ${grp.padEnd(42)} ${String(g.passed).padStart(4)}/${String(g.total).padEnd(4)} (${pct}%)`);
}

if (failures.length > 0) {
  console.log('\n--------------------------------------------------------------------');
  console.log(`  SAMPLE FAILURES (${failures.length} total, showing first 40):`);
  console.log('--------------------------------------------------------------------');
  failures.slice(0, 40).forEach((f, idx) => {
    console.log(`  ${idx + 1}. [${f.group}] ${f.id} | french="${f.french}" | spoken="${f.spoken}" | expected=${f.expectedMatch} got=${f.gotMatch}`);
  });
}
console.log('====================================================================\n');
process.exit(failures.length > 0 ? 1 : 0);
