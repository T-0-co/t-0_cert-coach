#!/usr/bin/env node
// Reads YOUR OWN CertSafari profile into <dir>/state.json. Read-only: it loads
// the certificate page and asks for progress, quizzes, attempts and notes. It
// never answers, starts, changes or deletes anything on the platform.
//
//   node <skill folder>/scripts/sync-certsafari.js [--dir .cert-coach] [--allow-partial]
//
// Run it from your working directory, with CERTSAFARI_PROFILE_ID set in the shell.
//
// Vendor and slug come from <dir>/exam.json (platform.vendor, platform.slug).
// The profile id is read from the environment only. It is never written to
// disk and never printed.

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const fail = (msg) => { console.error(`sync: ${msg}`); process.exit(1); };
const dir = args.includes('--dir') ? args[args.indexOf('--dir') + 1] : '.cert-coach';
if (!dir || dir.startsWith('--')) fail('--dir needs a path.');
const allowPartial = args.includes('--allow-partial');

const profileId = process.env.CERTSAFARI_PROFILE_ID;
if (!profileId) fail('set CERTSAFARI_PROFILE_ID in your environment (CertSafari → Profile).');
if (!/^[0-9a-f-]{36}$/i.test(profileId)) fail('CERTSAFARI_PROFILE_ID does not look like a profile id.');

const examPath = path.join(dir, 'exam.json');
if (!fs.existsSync(examPath)) fail(`${examPath} not found. Create it first (see examples/).`);
const exam = JSON.parse(fs.readFileSync(examPath, 'utf8'));
const { vendor, slug } = exam.platform || {};
if (!/^[a-z0-9-]+$/.test(vendor || '') || !/^[a-z0-9-]+$/.test(slug || '')) {
  fail('exam.json needs platform.vendor and platform.slug as they appear in the CertSafari URL.');
}

let chromium;
try { ({ chromium } = require('playwright')); } catch (e) {
  fail(`Playwright is missing. Run in ${path.resolve(__dirname, '..')}: npm install && npx playwright install chromium`);
}

const ORIGIN = 'https://www.certsafari.com';
const letterOf = (i) => 'ABCDEFGHIJ'[i];

(async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    await context.addInitScript(([id, origin]) => {
      if (location.origin !== origin) return; // never hand the id to embedded third-party frames
      try {
        localStorage.setItem('certsafari_user_id', JSON.stringify({
          userId: id, createdAt: Date.now(), expiresAt: Date.now() + 365 * 864e5,
        }));
      } catch (e) { /* storage blocked: the page will show an empty profile */ }
    }, [profileId, ORIGIN]);

    const page = await context.newPage();
    const seen = {};
    page.on('response', async (res) => {
      const url = res.url();
      for (const key of ['certificate-progress', 'get-quizzes']) {
        if (url.endsWith(`/api/${key}`) && res.ok()) {
          try { seen[key] = { body: await res.json(), sent: JSON.parse(res.request().postData() || '{}') }; } catch (e) { /* ignore */ }
        }
      }
    });

    const res = await page.goto(`${ORIGIN}/${vendor}/${slug}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    if (!res || res.status() !== 200) fail(`certificate page returned ${res ? res.status() : 'no response'}. Check vendor and slug.`);
    for (let i = 0; i < 60 && !(seen['certificate-progress'] && seen['get-quizzes']); i += 1) await page.waitForTimeout(500);
    if (!seen['certificate-progress'] || !seen['get-quizzes']) fail('the page did not load a profile. The site may have changed.');

    if (seen['get-quizzes'].sent.user_id !== profileId) fail('the page did not use your profile. The site may have changed.');

    // The platform's own key for this certificate can differ from the URL slug.
    const certKey = seen['get-quizzes'].sent.certificate;
    const post = (endpoint, body) => page.evaluate(async ([endpoint, body, id]) => {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, user_id: id }),
      });
      return r.ok ? r.json() : null;
    }, [endpoint, body, profileId]);

    const progress = seen['certificate-progress'].body;
    const quizList = seen['get-quizzes'].body.data || [];
    const quizzes = [];
    const attempts = [];
    let skipped = 0;

    for (const q of quizList) {
      const detail = await post('/api/get-quiz', { quiz_id: q.id });
      const data = detail && detail.data;
      if (!data) { skipped += 1; continue; }
      const byId = {};
      for (const item of Object.values(data.attempted_questions || {})) byId[item.id] = item;
      const answered = (data.question_attempts || []).length;
      quizzes.push({
        id: q.id, status: q.status, filter: q.domain || q.subdomain || null,
        started_at: q.created_at, updated_at: q.updated_at,
        total: q.total_questions, answered, correct: q.correct_answers,
      });
      (data.question_attempts || []).forEach((a, order) => {
        const item = byId[a.question_id];
        if (!item) { skipped += 1; return; }
        attempts.push({
          quiz_id: q.id, order, question_id: a.question_id,
          domain: item.domain, subdomain: item.subdomain,
          is_correct: !!a.is_correct,
          multi: (item.correct_answers || []).length > 1,
          picked: (a.response && a.response.selectedLetters) || [],
          correct: item.correct_answers || [],
          question: item.question,
          options: (item.options || []).map((text, i) => {
            const ex = (item.explanations || [])[i];
            return { letter: letterOf(i), text: String(text), why: ex && typeof ex === 'object' ? ex.explanation || '' : '' };
          }),
        });
      });
    }

    const notes = [];
    const summary = await post('/api/study-notes/summary', { certificate: certKey });
    if (!summary) skipped += 1;
    for (const d of (summary && summary.domains) || []) {
      const got = await post('/api/study-notes/by-domain', { certificate: certKey, domain: d.domain });
      if (!got) skipped += 1;
      for (const n of (got && got.notes) || []) {
        notes.push({ domain: n.domain, subdomain: n.subdomain, question: n.question, note: n.body, updated_at: n.updated_at });
      }
    }

    const state = {
      synced_at: new Date().toISOString(),
      platform: { name: 'certsafari', vendor, slug },
      bank: (progress.domains || []).map((d) => ({ domain: d.domain, total: d.bank_total, seen: d.seen })),
      quizzes, attempts, notes,
      ...(skipped ? { skipped } : {}),
    };

    // A partial read must not replace a good state.
    if (skipped && !allowPartial) {
      fail(`${skipped} runs, answers or notes could not be read. Nothing was written. Try again in a minute, or pass --allow-partial to write what was read.`);
    }

    fs.mkdirSync(dir, { recursive: true });
    // The state holds the platform's questions. Keep it out of whatever repository this folder sits in.
    const ignore = path.join(dir, '.gitignore');
    if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, '*\n');
    const statePath = path.join(dir, 'state.json');
    if (fs.existsSync(statePath)) {
      // Keep the previous state only when answers were added, so "new since last sync" survives a repeat sync.
      const before = JSON.parse(fs.readFileSync(statePath, 'utf8'));
      if ((before.attempts || []).length && !attempts.length) {
        fail('the profile came back empty, but the last sync had answers. Nothing was written. Check CERTSAFARI_PROFILE_ID.');
      }
      if ((before.attempts || []).length !== attempts.length) fs.copyFileSync(statePath, path.join(dir, 'state.prev.json'));
    }
    fs.writeFileSync(statePath, JSON.stringify(state, null, 1));
    console.log(`sync: ${quizzes.length} quizzes, ${attempts.length} answers, ${notes.length} notes → ${statePath}`);
  } finally {
    await browser.close();
  }
})().catch((e) => fail(e.message));
