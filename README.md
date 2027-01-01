# Personal Website

This is the site I point people to. It says what I work on, what I have built and how to reach
me, in one page that needs nothing installed.

Live at **[joshua-anojulu.github.io/Personal-Website](https://joshua-anojulu.github.io/Personal-Website/)**.

![The top of the site on a laptop screen. On the left, the name Joshua Anojulu in a large serif
face over one line: I build software people use, and I test whether machine-learning results
deserve the trust people give them. On the right, an island in the pale buff and blue of a
nautical chart, its coast fringed with fine detail and ringed by earlier coastlines left in as
depth contours. The island is the Mandelbrot set after eighty-seven iterations. Under the text, links into
the page and two buttons, Email me and Check out my GitHub.](docs/site.png)

The whole site is one HTML file, one stylesheet and one script: 79 KB together, with no framework
and nothing to build. The island is not a picture. The browser works it out while you read. The
land areas the page prints beside it, 12.5 after one iteration and 1.55 after eighty-seven, are counted
with the same formula, written a second time for that purpose. A test repeats the count, so the
printed numbers cannot drift away from the formula.

## What the page does

It says the same thing four times over, each time in more detail: one line, then three sentences,
then every project, then the full record. The chart behind the text is the Mandelbrot set, drawn
as an island on a nautical chart. It opens on the finished island, winds back to one smooth
outline as you begin to scroll, and gains detail as you read: by the end of each part it has had
as many iterations as that part has entries. Through the record it also moves in on one stretch of
coast, and the page ends on a spiral about 1,200 times closer than the whole island.

![The site scrolled from top to bottom. It opens on the finished island. As the first screen
leaves, the coast falls back to one smooth outline, and from there it grows new fringes of
detail as the entries go by, until the whole coast is lace. Through the record the chart moves
in on one bay, and the page ends inside a spiral of coastline.](docs/reading.gif)

Watch the coast rather than the text. The chart stands at twenty-four iterations when the
projects end and at eighty-seven when the record does, because there are twenty-four projects and
eighty-seven lines of record.

That is the point my research keeps returning to: what a result says depends on how finely you
measure it.

## How it works

- `index.html` is the page. It reads from top to bottom without JavaScript, and it carries the
  numbers that the script would otherwise fill in.
- `css/styles.css` holds the palette for day and for night, the layout, and the plain version of
  the page for a browser that cannot draw the chart.
- `js/site.js` draws the chart in one WebGL fragment shader on one canvas, fixed behind
  everything at every width.
- `img/` has a still of the island by day and by night, for a wide screen that cannot draw it.
- `papers/` has four accepted papers, each with a note on its first page saying where it
  appeared and which version this is.
- [`DESIGN.md`](DESIGN.md) is the contract for all of it. Read it before changing the page.
  `PLAN.md` and `PLAN-REVIEW-LOG.md` describe an earlier design and are kept for history.

Four decisions are worth knowing about before you change anything.

**The chart counts the page.** The script reads the outline out of the markup: the four sections,
each project, each line of the record. By the end of a part the chart has had one iteration for
each entry in it. Add a project with its lines in the record, and the island gains detail by
itself. Nothing in the coast is drawn by hand.

**The numbers in the HTML are the fallback.** A reader without JavaScript sees the figures that
are typed into `index.html`; where the chart draws, the page shows what `landArea()` counts on a
grid. The two have to agree, so `tests/numbers.test.mjs` takes that function out of `js/site.js`, runs it, and
compares.

**The shader reads the stylesheet.** `getComputedStyle` hands it `--paper`, `--land`, `--ink` and
the rest, so the chart and the page cannot drift apart, and night mode is one set of tokens
rather than a second palette in the script.

**Upright or slanted means something.** A nautical chart sets land features upright and water
features slanted. Here an upright title is work that is accepted, shipped or done, and a slanted
one is unpublished, pending or planned. It is one attribute in the markup, written twice, and a
test fails if the two disagree.

## Running it locally

```bash
git clone https://github.com/Joshua-Anojulu/Personal-Website.git
cd Personal-Website
python3 -m http.server 8000
```

Then open `http://localhost:8000`. Opening `index.html` straight from disk works too; serving it
is just closer to what GitHub Pages does.

## How it is deployed

GitHub Pages serves the `main` branch as it is: push to it and the live site changes. There is no
build step, and the empty file `.nojekyll` keeps Pages from making web pages out of `DESIGN.md` and
the two `PLAN` files.

## Tests

```bash
node --test                                          # Node 22, nothing to install

pip install -r tests/browser/requirements.txt
python -m pytest tests/browser                       # needs Chrome
```

The first ones read the markup, the stylesheet, the script and this README. They check that every
link inside the page has a target, that every file the page asks for is in the repository, that
every paper linked in the record is really there, that the outline the chart counts is complete
(each project has its block in the record, in the same order), that the printed iteration counts
are the numbers of entries, that the printed land areas are what `landArea()` counts, that the
rectangle the island is fitted into holds the island (on a grid too coarse for its thin tip), that
every palette sets every colour the shader reads, and that the 79 KB, the two land areas and the
1,200 on this page are right.

The others open the page in Chrome. After three iterations, after twenty-four and after eighty-seven they
go over the picture in squares of eight by eight pixels. Each square that is all land or all water
has to have the colour that the formula gives it, worked out a third time in Python. They also
check what a visitor gets without the chart, that nothing sticks out sideways on a phone with the
text twice as large, and that the page prints as a document.

GitHub runs both on every push to `main` and on every pull request.

## What it does not do

- Without WebGL the chart does not draw. The page becomes a plain document, and a wide screen
  gets the still from `img/` instead. A narrow screen gets the text alone.
- The fonts come from Google Fonts. If those requests are blocked the page falls back to Georgia
  and Arial Narrow and still reads.
- Close in, a pixel of the chart costs about fifty repetitions, and some cost hundreds. Once the
  chart has moved in, or past a hundred iterations, the script draws more coarsely while the page
  is moving (half the resolution on a sharp screen, three quarters on a plain one) and the fair
  copy once it stops. I have not measured the frame rate on a low-end phone.
- There is no analytics and nothing to sign up for. The only requests the page makes off its own
  domain are for those fonts: the stylesheet from `fonts.googleapis.com` and the font files from
  `fonts.gstatic.com`.

The page was built with an AI coding agent.
