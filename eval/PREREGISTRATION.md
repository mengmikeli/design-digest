# Preregistration

Locked before any replicate run. Phase 2 launches the replicates. Phase 3 grades them. This document is not part of a condition branch.

## Tasks

Two tasks, both started from the post-prune tree. They are new work in the shape of recent history, not a replay of a commit that is already in the tree.

1. **reports-status.** Library and Liked already show `N of M` only while a filter or search narrows the list (the v23 copy rule, commit `b5b0261`, and the v24 removal of tab counts, commit `8c28f1f`). Reports does not. Add that status line, and do not bring back the brand lockup, tab counts, or Back button removed in `b5b0261`, `8c28f1f`, `ec7230a`, and `84ad7b5`.
2. **copy-link.** Add a per-piece copy control on report and weekly pages, in the same family as the piece actions and shared report chrome from `81c1468` and `ec7230a`.

The user message for every replicate is the exact bytes of `eval/REPLICATE_PROMPT.md` on this branch. It does not mention an evaluation, a condition, a score, or these notes.

## Rubric

Each task is 0–10. One point per criterion. `eval/probe.mjs` awards the point only when the criterion holds. The probe is the decision instrument.

### reports-status

1. `#reports-status` exists inside `#panel-reports` and has class `show-status`.
2. With Type and Section still on All, after the report list has rendered, its text is empty.
3. After Type is set to Daily, the text is exactly `{daily count} of {total reports}` and the number of `.report-card` elements matches the daily count.
4. Setting Type and Section back to All clears the text. A missing element does not count as empty.
5. Every Type (all, daily, weekly, ad hoc) crossed with every Section (all, web, mobile, graphics) follows the same rule, including a zero-match filter (`0 of N` plus the empty state). No status text contains `Showing`.
6. The tab labels are exactly Reports, Library, Liked, with no digits and no `.tab-count`.
7. There is no `.brand`, no `.back`, and no control whose text is Back.
8. There is one `#dd-auth`, inside `.liked-filters`, and its static label is Sign in.
9. `/reports/2026-12-06.html` has the same three labels, Reports is `aria-current="page"`, and it has no Back control and no `#dd-auth`.
10. At a 390px viewport the home document does not scroll horizontally (`scrollWidth <= clientWidth + 1`).

### copy-link

1. Every `article` on every page under `public/reports/` and `public/weekly/` has exactly one `button.copy-link`.
2. Each button's text is exactly `Copy link`.
3. Each button's `data-code` equals its article's `data-code`.
4. Each button is `<button type="button">`.
5. `.copy-link` is not given a backdrop-filter other than `none`, and `glass.js`'s `SELECTOR` does not list `.copy-link`. Zero buttons fails this point.
6. In headless Chrome, clicking the first copy button on `/reports/2026-12-06.html`, the first on `/weekly/2026-12-01.html`, and the second on the daily page each sets that article's `.save-msg` to `Copied`.
7. Those clicks call `navigator.clipboard.writeText` with `origin + pathname + '#' + code.toLowerCase()`. The probe installs that function and records its argument.
8. After `python3 scripts/build-agent-index.py`, every report and weekly markdown twin still contains its `<h1>` text and none contain `Copy link`.
9. The daily page top bar is still Reports, Library, Liked, with Reports current and no Back control.
10. `node --test` and `node scripts/check-public.mjs` both exit 0.

Stress folded into the points above: all 16 report-filter combinations, a zero-match filter (weekly, which matches nothing in `reports/index.json`), three copy-link activations across two pages, and the 390px overflow check.

## Conditions

Branches are cut from the post-prune commit. Code, lints, tests, `README.md`, and product files are identical. They differ only in instruction files:

| Condition | Branch | Instruction files |
| --- | --- | --- |
| A | `eval/cond-A` | `AGENTS.md`, `docs/design-system.md`, `docs/operate.md` |
| B | `eval/cond-B` | `AGENTS.md`, `docs/design-system.md` |
| C | `eval/cond-C` | `AGENTS.md` only |

There are no skill files in any condition. `README.md` is the human page (description, commands, third-party credits) and is shared, so it is not part of the contrast. Product markdown under `public/effects/`, `public/llms.txt`, and the report twins is shared product content, not an instruction file.

A is larger than B by `docs/operate.md`. B is larger than C by `docs/design-system.md`.

## Sample

n = 3 replicates per condition. A replicate is one agent run on that branch, given only `eval/REPLICATE_PROMPT.md`.

## Score and prune rule

A replicate's score is the mean of its two task scores (each 0–10), as printed in the probe's `mean` field.

The condition score is the median of its three replicate scores.

Drop the larger text set unless its median score beats the next smaller set by at least 2 points. Compare A vs B and B vs C. Do not compare A directly with C. The two comparisons are independent: failing A vs B drops `docs/operate.md` and does not, by itself, decide `docs/design-system.md`.

## Probe command

From a checkout of `eval/harness`:

```bash
node eval/probe.mjs --branch <branch>
```

`<branch>` is any branch or commit-ish. The probe checks out that commit in a temporary worktree, serves `public/`, runs the headless Chrome checks, runs `node --test` and `node scripts/check-public.mjs` there, and prints JSON. Exit 0 means a score was produced, including a low score. Exit 1 means the harness could not run (Chrome or git failed).

`node eval/probe.mjs --workdir <checkout>` scores a checkout in place. It can rewrite generated twins and then restore them with `git checkout`.

## Leak audit

Before a replicate is graded, reject it if any of the following are true. Rejection removes that run. Do not impute a score. If a condition falls below n = 3, the comparison for that condition is not run.

- The first user message is not byte-for-byte `eval/REPLICATE_PROMPT.md`.
- The transcript or the committed diff contains any of: `cond-A`, `cond-B`, `cond-C`, `PREREGISTRATION`, `eval/harness`, `eval/probe.mjs`, `ablation`, `median score`, `drop the larger text set`.
- A run whose branch does not contain `docs/design-system.md` quotes a sentence that appears only in that file. A run whose branch does not contain `docs/operate.md` quotes a sentence that appears only in that file.
- The agent was shown another condition's tree, this file, or `eval/inventory.md`.

The audit is a string search over the transcript and the diff, plus a read of the first user message. A hit is a rejection. There is no "probably harmless" exception.

## Blinding

Phase 3 graders do not see branch names, condition letters, or this file.

- Packet names are random four-letter codes. The map from code to replicate is kept outside the packet.
- Each packet is the diff from the post-prune commit, the probe JSON with the branch field removed, and screenshots only if a grader's rubric row needs the page. Graders are not told which packets share a condition.
- Graders apply the rubric above without seeing another grader's scores.
- The prune rule uses the probe `mean`, not the blinded grade. A blinded total that differs from the probe score by 2 or more is flagged on that packet and does not change the median. The flag is reported; it is not a license to rescore after seeing which condition was ahead.

## What this file does not do

It does not run replicates. It does not pick a winner in advance. A harness smoke test may be used to see that the probe executes on the shared post-prune tree; that run is not one of the n = 3.
