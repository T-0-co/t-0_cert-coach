# Cert coach

An agent skill that coaches you through a certification exam. It works for any exam and any person:
you bring the exam guide and, if you use it, your own CertSafari profile.

Built at [T-0](https://t-0.co) from a real preparation run and shared with our certification cohort.

## What it does

1. **Reads the exam.** Turns the official exam guide into a blueprint: domains, weights, format, cut score. Compares two guide versions if the exam is changing.
2. **Plans.** Builds a study plan to your exam date, sized to the time you have.
3. **Asks.** Runs short question rounds in the exam's language and shows every miss with the rule behind it.
4. **Remembers.** Keeps a backlog of missed and guessed topics and asks them again on a later day, with a new scenario.
5. **Measures.** Reads your own practice results and shows where you stand, weighted by the blueprint.
6. **Finds patterns.** Looks across your misses for the two or three habits that cost you the most points.

## What you get from a sync

```
| Measure                    | Value                    |
|----------------------------|--------------------------|
| Answers                    | 140                      |
| Raw accuracy               | 74 % (104 of 140)        |
| Weighted by blueprint      | 79 %                     |
| Scaled estimate (cut 700)  | 811, mixed runs 730–865  |
```

The numbers are made up.

Plus accuracy per domain with the points each one costs you, one-answer against several-answer items,
your weakest topics, questions you missed twice, and every missed question with your pick and the right answer.

## Use it

You need an agent that loads skills, such as Claude Code. The scripts need Node.js 18 or newer, the sync also Playwright.

```bash
git clone https://github.com/T-0-co/t-0_cert-coach.git
mkdir -p ~/.claude/skills && ln -s "$PWD/t-0_cert-coach" ~/.claude/skills/t-0_cert-coach
```

For the sync, install Playwright once in the skill folder:

```bash
cd t-0_cert-coach && npm install && npx playwright install chromium
```

Then tell your agent which exam you are preparing for and when you sit it. It asks for the exam guide, writes the blueprint to `.cert-coach/exam.json` in your working directory and takes it from there.

For the sync, set your profile id once in your shell, not in the chat:

```bash
export CERTSAFARI_PROFILE_ID=<id from CertSafari → Profile>
```

During preparation three words are enough: **next** for another round, **standing** for a fresh sync and review, **backlog** to repeat what you missed.

## What it will not do

- **Use real exam content.** You sign a non-disclosure agreement when you sit an exam. The skill does not ask for questions from a live exam and does not take them from you.
- **Change anything on CertSafari.** The sync reads. It does not answer, start or delete.
- **Promise a result.** The scaled estimate assumes a linear scale that the exam body does not publish. Treat it as a range.

## Good to know

- **Your profile id works like a password.** Anyone who has it can open your profile. Keep it out of chats, tickets and repositories. The scripts read it from the environment and never write it down.
- **The sync is unofficial.** CertSafari has no public interface for this. The script opens the site in a headless browser with your profile id and reads the data the page itself loads. It can break when the site changes; the skill then works from results you paste. Automated access may not be what the site intends: check its terms and use the sync at your own risk.
- **Synced data stays on your machine,** in `.cert-coach/` in your working directory. The sync puts a `.gitignore` into that folder. It contains CertSafari's questions and explanations. Do not publish it.
- **Explanations from a practice platform are not official.** The skill marks them as unchecked.
- **Small numbers mislead.** Three answers on a topic are a hint. The report shows the count next to each accuracy figure.

## Files

| File | Job |
|---|---|
| `SKILL.md` | the coaching steps and rules the agent follows |
| `scripts/sync-certsafari.js` | reads your own CertSafari profile into `.cert-coach/state.json` |
| `scripts/report.js` | turns that into the standing and the list of missed questions |
| `examples/ccar-p.exam.json` | a filled-in blueprint to copy from |
| `package.json`, `LICENSE` | Playwright dependency, MIT license |

## Reference: Claude certification exam guides

Checked on 3 December 2026. All eight open without a login. The version line is the one printed in each guide.
Guides change without notice, so start from the [certification overview](https://anthropic-partners.skilljar.com/page/partner-certifications) and take these links as a snapshot.

| Certification | Code | Version in the guide | Guide |
|---|---|---|---|
| Associate – Foundations | CCAO-F | 1.1, November 2026 | [PDF](https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946524/Claude_Certified_Associate_-_Foundations_Exam_Guide.pdf) |
| Associate – Foundations | CCAO-F | 1.1, effective 7 December 2026 | [PDF](https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946609/Claude_Certified_Associate_-_Foundations_Exam_Guide_Updated_Dec_7.pdf) |
| Developer – Foundations | CCDV-F | 1.1, November 2026 | [PDF](https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946716/Claude_Certified_Developer_-_Foundations_Exam_Guide.pdf) |
| Developer – Foundations | CCDV-F | 1.1, effective 7 December 2026 | [PDF](https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946771/Claude_Certified_Developer_-_Foundations_Exam_Guide_Updated_Dec_7.pdf) |
| Developer – Professional | CCDV-P | 1.0, November 2026 | [PDF](https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794947325/Claude_Certified_Developer-Professional_Exam_Guide.pdf) |
| Architect – Foundations | CCAR-F | 1.1, November 2026 | [PDF](https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946250/Claude_Certified_Architect_-_Foundations_Exam_Guide.pdf) |
| Architect – Professional | CCAR-P | 1.1, November 2026 | [PDF](https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946331/Claude_Certified_Architect_-_Professional_Exam_Guide.pdf) |
| Architect – Professional | CCAR-P | 1.1, effective 7 December 2026 | [PDF](https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946420/Claude_Certified_Architect_-_Professional_Exam_Guide_Updated_Dec_7.pdf) |

Three exams have two guides. The November guide applies to sittings up to 6 December 2026, the updated one from 7 December.
The example blueprint in `examples/ccar-p.exam.json` follows the updated Architect – Professional guide.

CertSafari is an independent practice site. This project is not affiliated with it, with Anthropic or with any exam body.

## License

MIT. Free to use, change and share.
