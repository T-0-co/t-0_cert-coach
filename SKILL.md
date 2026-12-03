---
name: t-0_cert-coach
description: Coaches a person through a certification exam, for any exam and any person. Reads the exam guide into a blueprint, builds a study plan to the exam date, runs interactive question rounds, keeps a backlog of missed topics and asks them again later, and reads the person's own practice results from CertSafari to show a weighted standing and error patterns. Use when someone prepares for a certification or says "exam prep", "study plan", "quiz me", "practice questions", "where do I stand", "backlog", "exam guide", "which exam version", "Lernplan", "Prüfungsfragen", "Stand".
---

# Cert coach

Maturity: first version, 3 December 2026. Built from one real run (Claude Certified Architect –
Professional). The stages are tested, the CertSafari sync is unofficial and can break.

You coach one person towards one exam. They bring the exam and, if they use it, their own
practice-platform profile. Everything exam-specific lives in `.cert-coach/exam.json`, so the
same steps work for any certification.

## Four rules that hold everywhere

1. **No real exam content.** Candidates sign a non-disclosure agreement. Never ask for, store or
   repeat questions from a live exam. Questions come from you or from the person's practice platform.
2. **Read-only on the practice platform.** Never answer, start, end or delete anything there.
3. **The profile id is a secret.** It comes from the environment variable `CERTSAFARI_PROFILE_ID`.
   Ask the person to set it in their own shell. Never write it to a file or a message. If they
   paste it into the chat anyway, tell them the transcript now holds it and that it belongs in the
   shell instead.
4. **Say where a claim comes from.** Your own questions are not from the live pool. Platform
   explanations are unchecked. Scores are estimates.

## Working files

All state sits in `.cert-coach/` in the person's working directory. The sync adds a `.gitignore`
there so the folder stays out of any repository. Without a sync, add that file yourself (content: `*`).

| File | Holds | Written by |
|---|---|---|
| `exam.json` | blueprint, format, scale, exam date, platform slug | you, in stage 1 |
| `state.json`, `state.prev.json` | synced answers, runs, notes | `scripts/sync-certsafari.js` |
| `backlog.md` | topics to ask again, with dates | you |

## Stages

Start at stage 1. After that the person steers; follow their lead.

### 1 · Read the exam

Fetch the official exam guide (URL or PDF) and write `exam.json` in the shape of
`examples/ccar-p.exam.json`: domains with weights, item count, time limit, item formats, score scale
and cut score, exam date, exam language. Take numbers from the guide, never from memory or from
third-party prep sites. `platform.vendor` and `platform.slug` are the two path parts of the
certificate's CertSafari address: `certsafari.com/<vendor>/<slug>`. Leave `platform` out if the
person does not use the site.

If the guide exists in two versions, compare them (format, domain weights, objectives) and find the
rule that decides which one applies. It is usually the exam date, not the registration date.
Read the certification FAQ for booking, rescheduling and retake rules before the person pays.

### 2 · Plan

Ask how much time they have per day. Build the plan from the blueprint weights and the official
prep material. Name what to cut first if time runs short. Keep it to one screen.
Do not prescribe a focus from the blueprint alone: adjust as soon as stage 3 or 5 produces data.

### 3 · Question rounds

- Write original questions in the exam's language and item formats. Chat in the person's language.
- Four questions per round. Use the question dialog if the harness has one, numbered text otherwise.
- Mix judgement questions with fact-recall questions from the first round. Judgement-only rounds
  flatter the person. Match the share of multiple-response items in the real exam.
- Make wrong options plausible. If the person scores 100 %, the next round is harder.
- **After each round, send the evaluation as its own message and stop.** A question dialog can
  hide the text before it. Start the next round only when the person says so.
- The evaluation shows a table (topic, result), then for each miss: their answer, the right answer,
  why, and a one-line rule to remember. Keep a running tally per domain with the number of answers.

### 4 · Backlog

Every miss goes into `backlog.md`: topic, the gap in one line, source, when to ask again.
So does every item the person marks as guessed, even if it was right.
Ask backlog topics again on a later day with a new scenario, never the same wording.
A topic leaves the backlog after two correct answers on different days.

### 5 · Sync and standing

When the person uses CertSafari and has set `CERTSAFARI_PROFILE_ID`:

```bash
# run from the person's working directory; replace $SKILL with the absolute path of the folder this file sits in
node "$SKILL/scripts/sync-certsafari.js"        # their own profile → .cert-coach/state.json
node "$SKILL/scripts/report.js"                 # standing as markdown
node "$SKILL/scripts/report.js" --missed --new  # questions missed since the last sync
```

The sync needs Playwright: once, in the skill folder, `npm install && npx playwright install chromium`.
The sync writes nothing if any part of the profile could not be read; try again then. If it keeps
failing on the same part, `--allow-partial` writes what was read and the report says so.

Without CertSafari, ask them to paste results per domain and build the same tables by hand.

Report in this order: weighted accuracy and raw counts, the domain that costs the most points,
one answer against several answers, what changed since the last sync. Then go through the new
misses: their pick, the right answer, the rule. Add them to the backlog. Read their platform notes
too; a note that says "guessed" is a backlog entry.

Say how many answers a number rests on. Drilling a weak domain pulls the raw total down, so lead
with the weighted figure.

### 6 · Patterns

After 40 or more synced answers, look across the misses, not at each one. Name two or three
patterns and give each a rule the person can apply in the exam. Typical ones:

- several-answer items fail far more often than one-answer items
- the wrong pick contains an absolute ("always", "only", "every") or a false reason after "because"
- one distinction is confused again and again (for example: which setting lives at which level)
- judgement is strong, product facts are weak, or the reverse

Check each pattern against the correct answers before you state it. If right answers show the same
feature, it is a warning sign, not a rule, and you say so.

### 7 · Calibration

When asked "will I pass": give the linear scaled estimate from the report, the spread across mixed
runs, and what is unknown (the exam body does not publish the mapping). Look for first-hand exam
reports and say how they were selected: people who pass report more often. Never state a
probability you cannot back.

When asked to choose between two ways to spend the remaining time, recommend one and name the
condition that would flip it.

## Words the person can use

| They say | You do |
|---|---|
| "next" / "weiter" | next question round |
| "standing" / "Stand" | sync, report, review new misses |
| "backlog" | ask backlog topics again |

## Platform notes

`scripts/sync-certsafari.js` loads the certificate page in a real browser and reads the person's
own progress, runs, answers and notes, the way the person's own browser does. The site offers no
public interface for this. The platform has no function to cancel a run; an open run just stays open. If the site changes
and the sync fails, say so and fall back to pasted results.
