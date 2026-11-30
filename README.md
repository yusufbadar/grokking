# Watching Grokking Happen

A live, in-browser demo and a 10 slide presentation on **grokking in modular arithmetic**, by Yusuf Badar and Prattay Dey.

Based on: Power, A., Burda, Y., Edwards, H., Babuschkin, I., & Misra, V. (2022). **Grokking: Generalization beyond overfitting on small algorithmic datasets.** arXiv:2201.02177.

## What is here

| Path | What it is |
|---|---|
| `src/` | The demo: React + [Astryx](https://github.com/meta/astryx) with a custom cobalt theme. Training runs in a Web Worker. |
| `src/engine/grok.js` | The model: one hidden layer (64 neurons, square activation), AdamW, full batch, trained on `a op b mod 31`. Plain JavaScript, no ML library. |
| `presentation/index.html` | The slides (Cobalt Grid design, fixed 1920×1080 stage, keyboard and swipe navigation, speaker notes in each slide's `data-notes`). |
| `presentation/Watching-Grokking-Happen.pptx` | The same deck as an editable PowerPoint file with speaker notes, ready for Google Slides. |
| `presentation/SCRIPT.md` | Who says what, slide by slide, plus a 2 minute demo run sheet. |
| `public/slides/` | A copy of the slides that ships with the site, so they are served at `/slides/`. |

## Run the demo locally

```bash
npm install
```

```bash
npm run dev
```

Open the printed URL. Controls: **Space** train or pause, **R** reset, **D** weight decay off and on. The slides are at `/slides/`.

## Deploy on Vercel

1. Push this repo to GitHub.
2. In Vercel, choose **Add New Project** and import the repo. It detects Vite; `vercel.json` already sets the build command (`npm run build`) and output folder (`dist`).
3. Deploy. The demo is at the root URL and the slides at `/slides/`.

## Put the slides in Google Slides

Upload `presentation/Watching-Grokking-Happen.pptx` to Google Drive and open it with Google Slides (or in an existing deck: **File > Import slides**). All text is editable, speaker notes come along, and the fonts (Newsreader, Hanken Grotesk, DM Mono) are Google Fonts, so they render as designed. The grid, rules and charts are a background picture on each slide.

## Rebuild the slides and the PPTX

The HTML deck is generated from `presentation/build/deck.src.html` plus the figure code in `make_svgs.py`. The PPTX is generated from the HTML.

```bash
npm install --no-save pptxgenjs playwright
```

```bash
npx playwright install chromium
```

```bash
presentation/build/build.sh
```

## How the demo stays honest

- The network sees only the training split. Held-out accuracy is measured on equations it never trained on.
- Default run (a + b, 60% of the table, weight decay 0.5, seed 1): about 99% training accuracy near step 260, then held-out accuracy reaches 99% near step 2,900.
- With weight decay off it memorizes and stays stuck near chance for the full 10,000 step budget. Turning decay on mid-run makes it grok.
- "Clean waves" counts neurons whose weights over the numbers 0 to 30 are at least 70% one sine wave. The clock panel projects the neurons that share the most common frequency onto their top two principal components.
