# Design contract: Personal-Website

Revised December 2026. This replaces the October "calibration chart" contract.

## Idea

My research keeps arriving at the same point: what a result says depends on how finely you
measure it. One of my papers has it in the title: the verdict of a baseline depends on its
granularity. The page is built on the oldest picture of that idea, the coastline paradox.
Measure a coast with a shorter ruler and it gets longer.

So the page describes the same person four times, each time with a finer ruler: one line,
then three sentences, then every project, then the full record. A coastline drawn beside the
text is surveyed again at each step and gains detail as you scroll.

## The one bold element

The coast. Everything else on the page stays quiet so that it is the thing people remember.
Do not add a second showpiece.

Rules for the coast:

- It is generated from the page's own outline by `js/site.js`. Every entry is one stretch of
  coast, and each survey pass replaces a stretch with one shorter stretch per entry beneath
  it. Never draw or adjust the line by hand, and never add detail that is not an entry.
- The survey log is measured from the drawn line: stretches, mean ruler (length divided by
  stretches) and length, all in units of the first straight survey. The fractal dimension is
  a least-squares fit of Richardson's relation, length ~ ruler^(1 - D), over the four passes.
  If a number looks wrong, fix the outline or the code, not the number.
- `SEED` in `js/site.js` picks which coast the outline produces. It was chosen once. Changing
  it redraws everything, so do not change it casually.
- Upright names are work that is accepted, shipped or done. Slanted names are work that is
  unpublished, pending or still planned. This follows the chart convention of upright
  lettering for land and slanted lettering for water. It is set with `data-status="open"`,
  and it must stay honest: when a status changes, change the attribute.
- The page must be complete without JavaScript. The chart and the numbers in `index.html`
  are a snapshot of the finished survey; the script redraws and recomputes them on load.

## How the outline is marked up

| Attribute | Where | Meaning |
|---|---|---|
| `data-pass="0"` to `"3"` | the four sections | the four survey passes |
| `data-node`, `data-label` | the lede, the three sentences, each project | an entry and its name on the chart |
| `data-in` | each project | the sentence it belongs under (`r`, `s` or `t`) |
| `data-status="open"` | a project and its record block | slanted: unpublished, pending or planned |
| `data-of` | each block in the record | the project whose lines these are; every `li` is one entry |
| `data-m` | numbers in the text and the log | filled in by the script from the measured coast |

To add a project, add an `article` in "Project by project" and a matching `data-of` block in
"The record", in the same order. To add a fact, add an `li`. The coast grows a stretch by
itself. Afterwards, refresh the snapshot for readers without JavaScript: open the page at
desktop width, scroll to the end, run `copy(document.getElementById('coast').outerHTML)` in
the console, paste it over the `svg` in `index.html`, and update the `data-m` numbers from
the survey log.

## Palette

A nautical chart by day, and the dimmed palette a bridge display uses at night.

| Token | Day | Night | Use |
|---|---|---|---|
| `--paper` | `#F6F9F8` | `#0C151E` | deep water, and the page |
| `--shallows` | `#D5E7EE` | `#173446` | the tint along the coast |
| `--land` | `#F1E3BD` | `#2C2B21` | chart buff |
| `--ink` | `#14243A` | `#DCE5EC` | text and the coast |
| `--ink-soft` | `#4B5B72` | `#9FB1C0` | secondary text, leaders |
| `--magenta` | `#A61E74` | `#EC8CCB` | chart magenta: links, measurements, where you are |
| `--rule` | `#C8D5DB` | `#263643` | section separators |
| `--ghost` | `#8498A6` | `#5F788A` | the earlier, coarser surveys |

Magenta means one thing: a measurement or the reader's position. Do not use it as decoration.

## Type

- Libre Caslon Display for the name and section titles.
- Libre Caslon Text for everything that is read. Its italic carries meaning (see above), so
  do not use italic for emphasis.
- Barlow Semi Condensed for anything measured or labelled: the chart, the survey log, dates
  and roles, links. Tabular figures. No capitals for labels and no monospace.

## Layout

- Wide screens: text on the left, set in open water; the coast runs down the right and the
  land runs off the edge of the page. The chart column holds the coast, the project names,
  the ruler and the survey log, and stays in view while the text scrolls.
- Narrow screens: the coast becomes a strip that stays at the top, with one line saying
  which pass and which entry the reader is on.
- No cards, no numbered markers, no arrows on links.

## Copy

Plain first person. Every number on the page has a source in a repository, an acceptance
email or the application record. Status words are exact: "accepted," "poster," "unpublished
manuscript," "patent pending," "planned," "paused." If a status changes, change the word.
Each pass must be true on its own: someone who stops after the three sentences should not
have been told anything the record does not support.

## Quality floor

- No horizontal scroll at 360 px.
- Visible keyboard focus everywhere. The chart's names are pointer shortcuts only; the
  headings and the survey log are the keyboard route.
- `prefers-reduced-motion` turns off the load sequence and smooth scrolling, and the coast
  steps from pass to pass instead of bending.
- Text contrast at least 4.5:1 in both palettes.
