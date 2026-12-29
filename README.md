# Personal Website

The personal site of Joshua Anojulu: research, publications, the software I have built, and
how to reach me. It is a single static page with no build step and no dependencies, served
by GitHub Pages at
[joshua-anojulu.github.io/Personal-Website](https://joshua-anojulu.github.io/Personal-Website/).

The page describes the same work four times, each time in more detail: one line, three
sentences, every project, then the full record. The page itself is a chart: the Mandelbrot
set, drawn as an island on a nautical chart, fills the window behind the text. It opens on
the finished island, winds back to a smooth egg as you start to scroll, and then gains an
iteration with every entry you read. Through the record the chart also moves in on one
stretch of coast, and the page ends on a spiral more than a thousand times closer than the
whole island.

That is the point my research keeps returning to: what a result says depends on how finely
you measure it.

The island is not decoration. `js/site.js` computes it in a WebGL shader from the page's own
outline, one iteration per entry, and the land areas in the survey log are measured by the
same script.

## Design

[`DESIGN.md`](DESIGN.md) is the design contract: the idea, the rules that keep the island
honest, how entries are marked up, palette, type and layout. Read it before changing the
page.

## Built with

- HTML, CSS, JavaScript and one WebGL fragment shader, written with an AI coding agent
- [Libre Caslon](https://fonts.google.com/specimen/Libre+Caslon+Text) and
  [Barlow Semi Condensed](https://fonts.google.com/specimen/Barlow+Semi+Condensed) from
  Google Fonts

## Project structure

```text
.
|-- index.html      the whole page; it reads fine without JavaScript
|-- css/
|   `-- styles.css  tokens, layout, and the chart's colours for day and night
|-- js/
|   `-- site.js     reads the outline, draws the island, follows the reader (optional)
|-- img/            a still of the island at 80 iterations, for browsers that cannot draw it
|-- papers/         public copies of accepted papers, each with a note on its first page
`-- DESIGN.md       the design contract
```

`PLAN.md` and `PLAN-REVIEW-LOG.md` record an earlier design and are kept for history.

## Running it locally

Serve the folder over HTTP so relative paths resolve the way they do on GitHub Pages:

```bash
git clone https://github.com/Joshua-Anojulu/Personal-Website.git
cd Personal-Website
python -m http.server 8000
```

Then open `http://localhost:8000`.
