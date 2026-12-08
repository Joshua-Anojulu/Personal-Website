# Personal Website

The personal site of Joshua Anojulu: research, publications, the software I have built, and
how to reach me. It is a single static page with no build step and no dependencies, served
by GitHub Pages at
[joshua-anojulu.github.io/Personal-Website](https://joshua-anojulu.github.io/Personal-Website/).

The page describes the same work four times, each time in more detail: one line, three
sentences, every project, then the full record. A coastline drawn beside the text is
surveyed again at each step, so it gains detail as you scroll and its measured length grows.
That is the coastline paradox, and it is the point my research keeps returning to: what a
result says depends on how finely you measure it.

The coast is not decoration. `js/site.js` generates it from the page's own outline, one
stretch of coast per entry, and the survey log beside it is measured from the line that was
drawn.

## Design

[`DESIGN.md`](DESIGN.md) is the design contract: the idea, the rules that keep the coast
honest, how entries are marked up, palette, type and layout. Read it before changing the
page.

## Built with

- HTML, CSS and JavaScript, written with an AI coding agent
- [Libre Caslon](https://fonts.google.com/specimen/Libre+Caslon+Text) and
  [Barlow Semi Condensed](https://fonts.google.com/specimen/Barlow+Semi+Condensed) from
  Google Fonts

## Project structure

```text
.
|-- index.html      the whole page, with a static copy of the finished chart
|-- css/
|   `-- styles.css  tokens, layout, and the chart's styles for day and night
|-- js/
|   `-- site.js     reads the outline, generates the coast, follows the reader (optional)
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
