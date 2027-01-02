# Design contract: Personal-Website

Revised December 2026. This replaces the "coastline" contract from earlier in December and the
October "calibration chart" contract.

Changed on 2026-12-17 at the owner's request: the readout, the "Watch the island grow" preview
button, the "By the end of this section" line under each heading and the footer were removed.
The second pass is headed "About me". Do not bring any of these back without being asked.

## Idea

My research keeps arriving at the same point: what a result says depends on how finely you
measure it. One of my papers has it in the title: the verdict of a baseline depends on its
granularity. The page is built on the clearest picture of that idea I know, the Mandelbrot
set. Its rule fits on one line: for a point c, start at zero and repeat z -> z*z + c, and see
whether z runs away. How much of its coast you can see depends only on how many times you
are willing to repeat the rule.

So the page describes the same person four times, each time in more detail: one line, then
three sentences, then every project, then the full record. The page itself is a chart: the
Mandelbrot set, drawn as an island, fills the window behind the text. It opens on the
finished island. Scrolling winds it back to a smooth egg, and from there its coast gains
detail with every entry the reader reads.

## The one bold element

The chart. It is the page's background at every width, and everything else stays quiet so
that it is the thing people remember. Do not add a second showpiece.

Rules for the chart:

- It is computed, never drawn. `js/site.js` renders the set in a WebGL fragment shader. The
  land after N iterations is every point whose smooth escape level is above N. Nothing is
  added to the coast by hand.
- The iterations come from the page. Each entry is one iteration, and the script counts the
  entries in the markup: 1 line, 3 sentences, 24 projects, 87 lines of record. Add an entry
  and the island gains an iteration.
- The first screen is the exception, and it says so. When the page opens, the island grows
  from one iteration to the last count (87) in about four seconds and rests there, so the
  page lands on the finished island and not on an egg. As the first screen scrolls away the
  count winds back to 1, and the reading starts from there. The opening paragraph tells the
  reader this.
- Earlier coasts stay on the chart as depth contours, where there is room between them for a
  line. On the land, the green fringe is
  the ground the next iteration removes, the faint lines are the next few coasts, and the buff
  ground is what survives every iteration the chart tries (160 for the whole island, 80 more
  than the count once it has moved in). That is the set itself, to within the width of a line.
- New iterations only change the coast at a finer scale. So through the record the chart
  also moves in on one point of the coast (`TARGET`, the centre of a spiral), until it is
  `NEAR` times closer at the last line. Past the record it keeps going to `DEEP` times closer
  and `LAST` iterations. These constants were chosen once; changing them redraws the whole
  second half of the page.
- There is no preview button. The four seconds of growth when the page opens are the only
  motion on the page that the reader's own scrolling does not drive.
- The numbers are measured. The land areas in the survey log are counted on a grid by
  `landArea()` in the script. If a number looks wrong, fix the code, not the number.
- Upright titles are work that is accepted, shipped or done. Slanted titles are work that is
  unpublished, pending or still planned. This follows the chart convention of upright
  lettering for land and slanted lettering for water. It is set with `data-status="open"`,
  and it must stay honest: when a status changes, change the attribute.
- The page must be complete without JavaScript. `index.html` carries the numbers, and
  `img/` holds a still of the island at 80 iterations for wide screens that cannot draw it.

## How the outline is marked up

| Attribute | Where | Meaning |
|---|---|---|
| `data-pass="0"` to `"3"` | the four sections | the four passes |
| `data-node`, `data-label` | the lede, the three sentences, each project | an entry and its name |
| `data-in` | each project | the sentence it belongs under (`r`, `s` or `t`) |
| `data-status="open"` | a project and its record block | slanted: unpublished, pending or planned |
| `data-of` | each block in the record | the project whose lines these are; every `li` is one entry |
| `data-after-passes` | the notes | where the chart goes on by itself |
| `data-m` | numbers in the text and the survey log | filled in by the script |

To add a project, add an `article` in "Project by project" and a matching `data-of` block in
"The record", in the same order. To add a fact, add an `li`. The island gains the iterations
by itself. Afterwards, open the page, read the new numbers from the survey log in the notes,
and copy them into the `data-m` spans in `index.html` so that readers without JavaScript see
the same figures.

`node --test` holds this part of the contract: it fails if a project has no block in the record,
if the two disagree about `data-status`, or if the numbers in `index.html` are not the ones the
script measures. It also holds the rectangle the island is fitted into, the colours every palette
has to set, and the figures quoted in `README.md`. It opens no browser, so nothing in it can tell
you that the chart draws, that the type is right or that a layout holds: look at the page.

## Palette

A nautical chart by day, and the dimmed palette a bridge display uses at night. The shader
reads these tokens from the stylesheet, so the chart and the page cannot drift apart.

| Token | Day | Night | Use |
|---|---|---|---|
| `--paper` | `#F6F9F8` | `#0C151E` | deep water, and the page |
| `--shallows` | `#D5E7EE` | `#173446` | the tint along the coast |
| `--land` | `#F1E3BD` | `#3A3728` | chart buff: ground that survives every iteration tried |
| `--low` | `#F7F0DB` | `#25261F` | ground that later iterations remove |
| `--tidal` | `#D6E4C8` | `#22382D` | chart green: ground the next iteration removes |
| `--ink` | `#14243A` | `#DCE5EC` | text and the coast |
| `--ink-soft` | `#4B5B72` | `#9FB1C0` | secondary text |
| `--magenta` | `#A61E74` | `#EC8CCB` | chart magenta: links, measurements, where you are |
| `--rule` | `#C8D5DB` | `#263643` | section separators |
| `--ghost` | `#8498A6` | `#5F788A` | earlier coasts, and the coasts still to come |

Magenta means one thing: a measurement or the reader's position. Do not use it as decoration.

## Type

- Libre Caslon Display for the name and section titles.
- Libre Caslon Text for everything that is read. Its italic carries meaning (see above), so
  do not use italic for emphasis.
- Barlow Semi Condensed for anything measured or labelled: the survey log, dates
  and roles, links. Tabular figures. No capitals for labels and no monospace.

## Layout

- One canvas, fixed behind everything and the size of the window, carries the chart at every
  width. Nothing else on the page has a background picture.
- Text clears a soft patch of the chart around itself: paper colour with feathered edges, so
  the linework fades out before it reaches a word. On wide screens each section is one
  sheet on the left and the island keeps to the right of it. On narrow screens each block
  of text is its own patch, the island sits in the middle of the window behind them, and it
  shows through the gaps between blocks (`--window`).
- The name and the first line are the only text without a patch. They sit on open water.
- Between the projects and the record, after the record, and at the very end, the page
  leaves a stretch with no text (`.plate`). There the island takes the middle of the window
  and the chart has the screen to itself. The page ends on the spiral.
- No readout. Nothing on the chart labels the iteration count, the position or the scale.
  The survey log in the notes holds the numbers.
- No cards, no borders around text, no numbered markers, no arrows on links.

## Copy

Plain first person. Every number on the page has a source in a repository, an acceptance
email or the application record. Status words are exact: "accepted," "poster," "unpublished
manuscript," "patent pending," "planned," "paused." If a status changes, change the word.
Each pass must be true on its own: someone who stops after the three sentences should not
have been told anything the record does not support.

## Quality floor

- No horizontal scroll at 360 px.
- Visible keyboard focus everywhere. The chart is a picture with a text label. Nothing in it
  is needed to read or navigate the page.
- Text never sits on the chart without its patch, except the name and first line on open
  water.
- `prefers-reduced-motion` turns off smooth scrolling, the growth when the page opens, the
  move in on the coast and the glide to the middle of the window: the
  chart shows the whole island throughout. Its detail changes in steps: back to the smooth outline
  when about a third of the first screen has gone by, and then with each entry. It still shrinks
  from its opening size as the first screen scrolls away.
- Close in, a pixel costs about fifty repetitions, and some cost hundreds. While the page is
  moving the chart draws more coarsely, and the fair copy when it stops.
- Text contrast at least 4.5:1 in both palettes.
