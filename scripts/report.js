#!/usr/bin/env node
// Turns <dir>/exam.json and <dir>/state.json into a markdown report.
//
//   node <skill folder>/scripts/report.js [--dir .cert-coach]           standing
//   node <skill folder>/scripts/report.js --missed [--new] [--dir …]    missed questions
//
// --new limits --missed to answers added since the previous sync.
// No network access. Reads the state.json that sync-certsafari.js writes.

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const dir = args.includes('--dir') ? args[args.indexOf('--dir') + 1] : '.cert-coach';
if (!dir || dir.startsWith('--')) { console.error('report: --dir needs a path.'); process.exit(1); }
const read = (name, required = true) => {
  const p = path.join(dir, name);
  if (!fs.existsSync(p)) {
    if (required) { console.error(`report: ${p} not found.`); process.exit(1); }
    return null;
  }
  return JSON.parse(fs.readFileSync(p, 'utf8'));
};

const exam = read('exam.json');
const state = read('state.json');
const prev = read('state.prev.json', false);

const pct = (c, n) => (n ? `${Math.round((100 * c) / n)} %` : '–');
const cell = (c, n) => `${c} of ${n}`;
const table = (head, rows) => [
  `| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`,
  ...rows.map((r) => `| ${r.join(' | ')} |`),
].join('\n');

// Map a platform domain label to a blueprint domain: by a leading number such as
// "3. …" or "Domain 3: …" first, then by name (longest name wins). Names are compared
// without punctuation and with "&" read as "and".
const blueprint = (exam.domains || []).filter((d) => d.name && typeof d.weight === 'number');
const norm = (t) => String(t || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const byNameLength = [...blueprint].sort((a, b) => b.name.length - a.name.length);
const domainOf = (label) => {
  const num = /^\s*(?:domain\s*)?(\d+)/i.exec(String(label || ''));
  const text = norm(label);
  return blueprint.find((d) => num && String(d.id) === num[1])
    || byNameLength.find((d) => text.includes(norm(d.name)))
    || null;
};

const attempts = (state.attempts || []).map((a) => ({
  ...a, picked: a.picked || [], correct: a.correct || [], options: a.options || [], question: a.question || '',
}));
const key = (a) => `${a.quiz_id}:${a.order}`;
const known = new Set(prev ? (prev.attempts || []).map(key) : []);
const fresh = prev ? attempts.filter((a) => !known.has(key(a))) : [];
const tally = (list) => ({ c: list.filter((a) => a.is_correct).length, n: list.length });

if (args.includes('--missed')) {
  const pool = (args.includes('--new') && prev ? fresh : attempts).filter((a) => !a.is_correct);
  const out = [`# Missed questions (${pool.length})`, '',
    'Explanations come from the practice platform and are not checked against official documentation.'];
  for (const a of pool) {
    out.push('', `## ${a.subdomain || a.domain}`, '', a.question, '',
      `Picked: ${a.picked.join(', ') || '–'} · Correct: ${a.correct.join(', ')}`, '');
    for (const o of a.options) {
      const right = a.correct.includes(o.letter);
      const chosen = a.picked.includes(o.letter);
      if (!right && !chosen) continue;
      out.push(`- **${o.letter}** (${right ? 'correct' : 'wrong'}${chosen ? ', picked' : ''}): ${o.text}${o.why ? `\n  - ${o.why}` : ''}`);
    }
  }
  console.log(out.join('\n'));
  process.exit(0);
}

// --- Standing ---------------------------------------------------------------

const all = tally(attempts);
const perDomain = blueprint.map((d) => {
  const t = tally(attempts.filter((a) => domainOf(a.domain) === d));
  return { ...d, ...t, lost: t.n ? d.weight * (1 - t.c / t.n) : null };
});
const covered = perDomain.filter((d) => d.n > 0);
const weightSum = covered.reduce((s, d) => s + d.weight, 0);
const weighted = weightSum ? covered.reduce((s, d) => s + d.weight * (d.c / d.n), 0) / weightSum : null;
const unmapped = attempts.filter((a) => !domainOf(a.domain)).length;

const scale = exam.scale || {};
const toScale = (share) => Math.round(scale.min + share * (scale.max - scale.min));
const hasScale = [scale.min, scale.max, scale.cut].every((v) => typeof v === 'number');

// Mixed runs only: a run filtered to one domain says nothing about the whole exam.
const mixed = (state.quizzes || []).filter((q) => !q.filter && q.answered >= 20 && Number.isFinite(q.correct));
const mixedShares = mixed.map((q) => q.correct / q.answered);

const out = [`# ${exam.name || 'Exam'}: standing`, ''];
out.push(`Synced ${String(state.synced_at || '').slice(0, 16).replace('T', ' ')} UTC${exam.exam_date ? ` · exam on ${exam.exam_date}` : ''}`, '');

out.push(table(['Measure', 'Value'], [
  ['Answers', String(all.n)],
  ['Raw accuracy', `${pct(all.c, all.n)} (${cell(all.c, all.n)})`],
  ['Weighted by blueprint', weighted === null ? '–' : `${Math.round(weighted * 100)} %`],
  ...(hasScale && weighted !== null ? [[
    `Scaled estimate (cut ${scale.cut})`,
    `${toScale(weighted)}${mixedShares.length > 1 ? `, mixed runs ${toScale(Math.min(...mixedShares))}–${toScale(Math.max(...mixedShares))}` : ''}`,
  ]] : []),
  ...(prev ? [['Since last sync', fresh.length ? `${cell(tally(fresh).c, fresh.length)} (${pct(tally(fresh).c, fresh.length)})` : 'nothing new']] : []),
]), '');

out.push('## By domain', '', table(
  ['Domain', 'Weight', 'Correct', 'Accuracy', 'Points lost'],
  [...perDomain].sort((a, b) => (b.lost || 0) - (a.lost || 0)).map((d) => [
    d.name, `${d.weight} %`, d.n ? cell(d.c, d.n) : '–', pct(d.c, d.n), d.lost === null ? '–' : d.lost.toFixed(1),
  ]),
), '');
if (unmapped) out.push(`${unmapped} answers could not be mapped to a blueprint domain and are left out of the weighting.`, '');

const single = tally(attempts.filter((a) => !a.multi));
const multi = tally(attempts.filter((a) => a.multi));
out.push('## By item format', '', table(['Format', 'Correct', 'Accuracy'], [
  ['One answer', cell(single.c, single.n), pct(single.c, single.n)],
  ['Several answers', cell(multi.c, multi.n), pct(multi.c, multi.n)],
]), '');

const subs = {};
for (const a of attempts) {
  const s = (subs[a.subdomain || a.domain] ||= { c: 0, n: 0 });
  s.n += 1; s.c += a.is_correct ? 1 : 0;
}
const weak = Object.entries(subs).map(([name, s]) => ({ name, ...s, miss: s.n - s.c }))
  .filter((s) => s.n >= 3 && s.miss >= 2).sort((a, b) => b.miss - a.miss || a.c / a.n - b.c / b.n).slice(0, 8);
if (weak.length) {
  out.push('## Weakest topics (three or more answers)', '',
    table(['Topic', 'Correct', 'Accuracy'], weak.map((s) => [s.name, cell(s.c, s.n), pct(s.c, s.n)])), '');
}

const wrongCount = {};
for (const a of attempts) if (!a.is_correct) (wrongCount[a.question_id] ||= []).push(a);
const repeats = Object.values(wrongCount).filter((l) => l.length > 1);
if (repeats.length) {
  out.push('## Missed more than once', '',
    ...repeats.map((l) => `- ${l[0].subdomain || l[0].domain}: ${l[0].question.slice(0, 140)}… (${l.length} times)`), '');
}

if ((state.quizzes || []).length) {
  out.push('## Runs', '', table(['Started', 'Scope', 'Status', 'Result'],
    [...state.quizzes].sort((a, b) => (a.started_at < b.started_at ? 1 : -1)).map((q) => [
      (q.started_at || '').slice(0, 16).replace('T', ' '), q.filter || 'all domains',
      q.status === 'finished' ? 'finished' : `open at ${q.answered} of ${q.total}`,
      q.answered && Number.isFinite(q.correct) ? `${cell(q.correct, q.answered)} (${pct(q.correct, q.answered)})` : '–',
    ])), '');
}

const bank = state.bank || [];
if (bank.length) {
  const total = bank.reduce((s, d) => s + (d.total || 0), 0);
  const seen = bank.reduce((s, d) => s + (d.seen || 0), 0);
  out.push(`Question bank covered: ${cell(seen, total)} (${pct(seen, total)}).`, '');
}
if (state.skipped) out.push(`This sync was partial: ${state.skipped} runs, answers or notes could not be read.`, '');
if ((state.notes || []).length) out.push(`Notes on the platform: ${state.notes.length}. They are in state.json under "notes".`, '');

out.push('## How to read this', '',
  '- Weighted accuracy uses the blueprint weights and only the domains with answers.',
  '- The scaled estimate assumes a linear scale. Exam bodies rarely publish the real mapping.',
  '- The range for mixed runs uses raw accuracy per run, not the weighted figure.',
  '- Drilling a weak domain pulls raw accuracy down. Weighted accuracy is the better guide.',
  '- A topic with three answers is a hint, not a finding.');

console.log(out.join('\n'));
