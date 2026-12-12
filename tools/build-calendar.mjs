// Builds data/calendar.json: a sparse public calendar of major world transits and symbolic dates.
// Run: npm run build-calendar   (development only; astronomy-engine is a devDependency, MIT licence)
//
// Selection rules (deliberately few events per year, no daily markers, no personal data):
//   - Eclipses: total, annular or hybrid solar eclipses and total lunar eclipses.
//   - Outer-planet sign ingresses (Jupiter to Pluto), tropical zodiac, geocentric apparent longitude of date.
//   - Exact conjunctions between two outer planets.
//   - BaZi: Li Chun, the solar term at which the Four Pillars year changes (Sun at 315 degrees).
//   - Numerology (Pythagorean): the Universal Year start (1 January) and the 11 November gateway date.
// Every entry carries a date, its tradition and a one-line reason it was selected. None is a market signal.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const A = require('astronomy-engine');

const YEARS = [2026, 2027];
const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const OUTER = ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'];
const ASTRO = 'Astrology (Western, tropical)', BAZI = 'BaZi (Chinese Four Pillars)', NUM = 'Numerology (Pythagorean)';
const DAY = 86400000;

const lon = (body, ms) => A.Ecliptic(A.GeoVector(A.Body[body], A.MakeTime(new Date(ms)), true)).elon;
const wrap = d => ((d + 540) % 360) - 180;
const iso = ms => new Date(ms).toISOString();
function bisect(f, a, b) { // f(a) and f(b) differ in sign (boolean); find the switch to one minute
  const fa = f(a);
  while (b - a > 60000) { const m = (a + b) / 2; if (f(m) === fa) a = m; else b = m; }
  return b;
}
function entry(ms, tradition, kind, title, reason) {
  const d = new Date(ms);
  return { date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16), tradition, kind, title, reason };
}

function eclipses(year) {
  const out = [], t0 = Date.UTC(year, 0, 1), t1 = Date.UTC(year + 1, 0, 1);
  for (let e = A.SearchGlobalSolarEclipse(A.MakeTime(new Date(t0))); e.peak.date.getTime() < t1; e = A.NextGlobalSolarEclipse(e.peak)) {
    if (e.kind === 'partial') continue;
    const kind = e.kind[0].toUpperCase() + e.kind.slice(1);
    out.push(entry(e.peak.date.getTime(), ASTRO, 'eclipse', `${kind} solar eclipse`,
      `A ${e.kind} solar eclipse: the Moon covers ${e.kind === 'annular' ? 'the centre of' : 'all of'} the Sun along a narrow track, a major eclipse in every astrological tradition.`));
  }
  for (let e = A.SearchLunarEclipse(A.MakeTime(new Date(t0))); e.peak.date.getTime() < t1; e = A.NextLunarEclipse(e.peak)) {
    if (e.kind !== 'total') continue;
    out.push(entry(e.peak.date.getTime(), ASTRO, 'eclipse', 'Total lunar eclipse',
      'The full Moon passes completely through Earth’s shadow, visible from a whole night-side hemisphere.'));
  }
  return out;
}

function ingresses(year) {
  const out = [], t0 = Date.UTC(year, 0, 1), t1 = Date.UTC(year + 1, 0, 1);
  for (const body of OUTER) {
    const sign = ms => Math.floor(lon(body, ms) / 30);
    let prev = sign(t0);
    for (let ms = t0 + DAY; ms <= t1; ms += DAY) {
      const s = sign(ms);
      if (s === prev) continue;
      const at = bisect(m => sign(m) === prev, ms - DAY, ms), forward = (s - prev + 12) % 12 === 1;
      const reason = forward
        ? `${body} moves into ${SIGNS[s]}; an outer planet changes sign only every ${{ Jupiter: 'year', Saturn: '2–3 years', Uranus: '7 years', Neptune: '14 years', Pluto: '12–30 years' }[body]}.`
        : `${body}, retrograde, steps back into ${SIGNS[s]} before resuming its course.`;
      out.push(entry(at, ASTRO, 'ingress', `${body} ${forward ? 'enters' : 're-enters'} ${SIGNS[s]}`, reason));
      prev = s;
    }
  }
  return out;
}

function conjunctions(year) {
  const out = [], t0 = Date.UTC(year, 0, 1), t1 = Date.UTC(year + 1, 0, 1);
  for (let i = 0; i < OUTER.length; i++) for (let j = i + 1; j < OUTER.length; j++) {
    const a = OUTER[i], b = OUTER[j], d = ms => wrap(lon(a, ms) - lon(b, ms));
    let prev = d(t0);
    for (let ms = t0 + DAY; ms <= t1; ms += DAY) {
      const cur = d(ms);
      if (Math.sign(cur) !== Math.sign(prev) && Math.abs(cur) < 10) {
        const at = bisect(m => d(m) > 0, ms - DAY, ms), where = lon(a, at);
        out.push(entry(at, ASTRO, 'conjunction', `${a}–${b} conjunction`,
          `${a} and ${b} meet at ${(where % 30).toFixed(0)}° ${SIGNS[Math.floor(where / 30)]}; this pair aligns only once every few decades.`));
      }
      prev = cur;
    }
  }
  return out;
}

const STEMS = [['Jia', 'Wood'], ['Yi', 'Wood'], ['Bing', 'Fire'], ['Ding', 'Fire'], ['Wu', 'Earth'], ['Ji', 'Earth'], ['Geng', 'Metal'], ['Xin', 'Metal'], ['Ren', 'Water'], ['Gui', 'Water']];
const BRANCHES = [['Zi', 'Rat'], ['Chou', 'Ox'], ['Yin', 'Tiger'], ['Mao', 'Rabbit'], ['Chen', 'Dragon'], ['Si', 'Snake'], ['Wu', 'Horse'], ['Wei', 'Goat'], ['Shen', 'Monkey'], ['You', 'Rooster'], ['Xu', 'Dog'], ['Hai', 'Pig']];
function baziYear(year) {
  const t = A.SearchSunLongitude(315, A.MakeTime(new Date(Date.UTC(year, 0, 20))), 30).date.getTime();
  const [stem, element] = STEMS[(year - 4) % 10], [branch, animal] = BRANCHES[(year - 4) % 12];
  const beijing = new Date(t + 8 * 3600000).toUTCString().slice(5, 11).trim();
  return [entry(t, BAZI, 'year-pillar', `Li Chun: ${stem} ${branch} (${element} ${animal}) year begins`,
    `The Sun reaches 315° (Li Chun, ${beijing} in Beijing), when the Four Pillars year changes to ${stem} ${branch}.`)];
}

function universal(year) {
  const digits = String(year).split('').reduce((s, c) => s + Number(c), 0);
  const reduce = n => (n === 11 || n === 22 || n === 33 || n < 10) ? n : reduce(String(n).split('').reduce((s, c) => s + Number(c), 0));
  const uy = reduce(digits), master = [11, 22, 33].includes(uy);
  const first = entry(Date.UTC(year, 0, 1), NUM, 'universal-year', `Universal Year ${uy} begins`,
    master ? `${String(year).split('').join('+')} = ${digits}, a master number kept unreduced.`
      : `${String(year).split('').join('+')} = ${digits} → ${uy}${uy === 1 ? ', the start of a new nine-year cycle' : ''}.`);
  first.time = null;
  const gate = entry(Date.UTC(year, 10, 11), NUM, 'gateway', '11/11 gateway',
    master ? `The repeated master number 11 falls inside a Universal Year ${uy}.` : 'The date repeats the master number 11, the most widely observed symbolic date in numerology.');
  gate.time = null;
  return [first, gate];
}

const years = {};
for (const y of YEARS) years[y] = [...eclipses(y), ...ingresses(y), ...conjunctions(y), ...baziYear(y), ...universal(y)]
  .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
const doc = {
  schema: 'fwce.calendar.v1',
  generated_with: 'astronomy-engine 2.1.19 (geocentric apparent positions, true ecliptic of date)',
  note: 'Cultural and symbolic dates only. Not market signals, not forecasts, and never a reason to trade.',
  years,
};
writeFileSync(new URL('../data/calendar.json', import.meta.url), JSON.stringify(doc, null, 1) + '\n');
for (const y of YEARS) { console.log(y, years[y].length); for (const e of years[y]) console.log(' ', e.date, e.time || '     ', e.tradition.split(' ')[0].padEnd(10), e.title); }
