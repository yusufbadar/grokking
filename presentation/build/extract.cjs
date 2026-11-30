// Reads the HTML deck in a headless browser and writes, for every slide:
//   bg/slide-NN.png  the slide with all text hidden (grid, rules, figures)
//   layout.json      every text block: position, font, size, colour, runs, lines
// build_pptx.cjs turns these into an editable .pptx.
const {chromium} = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const deckPath = path.resolve(__dirname, '..', 'index.html');
  const outDir = path.resolve(__dirname, 'out');
  fs.mkdirSync(path.join(outDir, 'bg'), {recursive: true});
  const browser = await chromium.launch();
  const page = await browser.newPage({viewport: {width: 1920, height: 1080}, deviceScaleFactor: 2});
  await page.goto('file://' + deckPath, {waitUntil: 'networkidle'});
  await page.addStyleTag({content: '*,*::before,*::after{transition:none!important;animation:none!important} .edit-toggle,.edit-hotzone,.progress{display:none!important}'});
  await page.evaluate(() => document.fonts.ready);
  const n = await page.evaluate(() => document.querySelectorAll('.slide').length);
  const slides = [];
  for (let i = 0; i < n; i++) {
    await page.evaluate(i => deck.showSlide(i), i);
    await page.waitForTimeout(150);
    const data = await page.evaluate(i => {
      const slide = document.querySelectorAll('.slide')[i];
      const blocks = [];
      const firstFont = f => f.split(',')[0].replace(/["']/g, '').trim();
      slide.querySelectorAll('[data-t]').forEach(el => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const vertical = cs.writingMode.startsWith('vertical');
        // Collect runs with the line each word landed on.
        const runs = [];
        let lastTop = null;
        const lineTol = parseFloat(cs.fontSize) * 0.5;
        const walk = (node, style) => {
          if (node.nodeType === 3) {
            const text = node.textContent.replace(/\s+/g, ' ');
            if (!text) return;
            const ccs = getComputedStyle(node.parentElement);
            const tt = ccs.textTransform;
            // split into words, keeping spaces attached
            const parts = text.match(/\S+\s*|\s+/g) || [];
            let offset = 0;
            for (const part of parts) {
              const range = document.createRange();
              const start = node.textContent.replace(/\s+/g, ' ') === node.textContent ? offset : null;
              let top = null;
              if (start !== null && part.trim()) {
                range.setStart(node, start);
                range.setEnd(node, start + part.trimEnd().length);
                const rects = range.getClientRects();
                if (rects.length) top = vertical ? rects[0].left : rects[0].top;
              }
              offset += part.length;
              const newLine = !vertical && top !== null && lastTop !== null && top - lastTop > lineTol && style.sup === 0;
              if (top !== null && style.sup === 0) lastTop = top;
              runs.push({
                text: tt === 'uppercase' ? part.toUpperCase() : part,
                bold: parseInt(ccs.fontWeight, 10) >= 600,
                font: firstFont(ccs.fontFamily),
                size: parseFloat(ccs.fontSize),
                sup: style.sup,
                breakBefore: newLine,
                spacing: ccs.letterSpacing === 'normal' ? 0 : parseFloat(ccs.letterSpacing),
              });
            }
          } else if (node.nodeType === 1) {
            if (node.tagName === 'BR') {
              runs.push({text: '', br: true});
              return;
            }
            const tag = node.tagName;
            const s = {...style};
            if (tag === 'SUP') s.sup = 1;
            if (tag === 'SUB') s.sup = -1;
            node.childNodes.forEach(c => walk(c, s));
          }
        };
        el.childNodes.forEach(c => walk(c, {sup: 0}));
        blocks.push({
          x: r.left, y: r.top, w: r.width, h: r.height,
          vertical,
          align: cs.textAlign === 'right' || cs.textAlign === 'end' ? 'right' : cs.textAlign === 'center' ? 'center' : 'left',
          lineHeight: cs.lineHeight === 'normal' ? parseFloat(cs.fontSize) * 1.2 : parseFloat(cs.lineHeight),
          color: cs.color,
          opacity: parseFloat(cs.opacity),
          runs,
        });
      });
      slide.querySelectorAll('[data-t]').forEach(el => (el.style.visibility = 'hidden'));
      return {notes: slide.dataset.notes || '', blocks};
    }, i);
    const file = path.join(outDir, 'bg', `slide-${String(i + 1).padStart(2, '0')}.png`);
    await page.screenshot({path: file});
    await page.evaluate(i => document.querySelectorAll('.slide')[i].querySelectorAll('[data-t]').forEach(el => (el.style.visibility = '')), i);
    slides.push({...data, bg: file});
  }
  fs.writeFileSync(path.join(outDir, 'layout.json'), JSON.stringify(slides, null, 1));
  console.log('extracted', slides.length, 'slides');
  await browser.close();
})();
