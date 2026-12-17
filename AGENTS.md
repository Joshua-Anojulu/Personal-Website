# Personal-Website: instructions for coding agents

One static page: `index.html`, `css/styles.css`, `js/site.js`. No build step, no dependencies.
GitHub Pages serves the `main` branch, so `main` is production the moment it changes.

## Before you change anything

- `DESIGN.md` is the design contract. Read it first. If a request conflicts with it, say so and ask. Do not quietly bend either one.
- `PLAN.md` and `PLAN-REVIEW-LOG.md` describe an earlier redesign that has since been replaced. They are history. `DESIGN.md` wins.

## Facts

Every number and status word on the page has a source: a repository, an acceptance email or
the application record (`DESIGN.md`, "Copy"). Never add, round, upgrade or reword a factual
claim on inference. If the source is not in front of you, ask for it and leave the line
alone. When a status changes, it gets its exact new word.

## Checks

```bash
python3 tests/check_site.py   # ids, in-page links, local files, alt text. No network.
node --check js/site.js       # syntax
python3 tests/smoke.py        # browser: the chart paints, nothing throws (needs playwright and pillow)
```

Run the first two before you call a change done, and the smoke test for anything that touches
`js/site.js`, the canvas or the layout. Report the command and its output. CI runs all three
on every pull request.

## Git

- Work on a branch and open a pull request. Never push to `main`.
- A commit made by an agent carries a `Co-Authored-By` trailer naming the model, as the history here already does.
