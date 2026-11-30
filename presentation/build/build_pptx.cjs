// Builds presentation/Watching-Grokking-Happen.pptx from out/layout.json.
// Each slide = background picture (grid, rules, figures) + native, editable
// text boxes placed where the HTML deck puts them, plus speaker notes.
const pptxgen = require('pptxgenjs');
const fs = require('fs');
const path = require('path');

const SKILL = process.env.PPTX_SKILL;
const PX = 1 / 144; // 1920 px wide stage onto a 13.333 in slide
const PT = 0.5; // px to points at that scale

const THEME = {
  name: 'Cobalt Grid',
  headFontFace: 'Newsreader',
  bodyFontFace: 'Hanken Grotesk',
  colors: {
    dk1: '1F2BE0', lt1: 'F0EBDE', dk2: '1F2BE0', lt2: 'E6E0CE',
    accent1: '1F2BE0', accent2: '5560E5', accent3: '8A90EE', accent4: '1F2BE0', accent5: '5560E5', accent6: '8A90EE',
    hlink: '1F2BE0', folHlink: '5560E5',
  },
};

const hex = c => {
  const m = c.match(/\d+(\.\d+)?/g).map(Number);
  return m.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
};

(async () => {
  const slides = JSON.parse(fs.readFileSync(path.join(__dirname, 'out', 'layout.json'), 'utf8'));
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_WIDE';
  pres.title = 'Watching Grokking Happen';
  pres.author = 'Yusuf Badar and Prattay Dey';
  pres.subject = 'Grokking on modular arithmetic, after Power et al. (2022)';
  pres.theme = {headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace};
  pres.defineSlideMaster({title: 'COBALT', background: {color: 'F0EBDE'}});

  slides.forEach((s, i) => {
    const slide = pres.addSlide({masterName: 'COBALT'});
    slide.background = {path: s.bg};
    for (const b of s.blocks) {
      const runs = [];
      const src = b.runs;
      for (let k = 0; k < src.length; k++) {
        const r = src[k];
        if (r.br || (r.breakBefore && runs.length)) {
          if (runs.length) {
            const prev = runs[runs.length - 1];
            prev.text = prev.text.replace(/\s+$/, '');
            prev.options.breakLine = true;
          }
          if (r.br) continue;
        }
        if (!r.text) continue;
        const color = hex(b.color);
        const opts = {
          fontFace: r.font,
          fontSize: Math.round(r.size * (r.sup ? 1 / 0.75 : 1) * PT * 2) / 2,
          bold: r.bold,
          color,
        };
        if (r.sup === 1) opts.superscript = true;
        if (r.sup === -1) opts.subscript = true;
        if (r.spacing) opts.charSpacing = Math.round(r.spacing * PT * 10) / 10;
        runs.push({text: r.text, options: opts});
      }
      if (!runs.length) continue;
      runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/\s+$/, '');

      // Leave room for small differences in font metrics between renderers.
      const slack = b.w * 0.12 + 40;
      let x = b.x, w = b.w + slack;
      if (b.align === 'right') x = b.x - slack;
      if (b.align === 'center') x = b.x - slack / 2;
      x = Math.max(0, x);
      w = Math.min(w, 1920 - x);
      let y = b.y, h = b.h + 6;
      const box = {
        x: x * PX, y: y * PX, w: w * PX, h: h * PX,
        margin: 0, valign: 'top', align: b.align, isTextBox: true, fit: 'none', wrap: true,
        lineSpacing: Math.round(b.lineHeight * PT * 10) / 10,
        paraSpaceBefore: 0, paraSpaceAfter: 0,
      };
      if (b.vertical) {
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        const len = b.h + 20, thick = b.w + 6;
        Object.assign(box, {x: (cx - len / 2) * PX, y: (cy - thick / 2) * PX, w: len * PX, h: thick * PX, rotate: 90, align: 'center', wrap: false});
      }
      slide.addText(runs, box);
    }
    slide.addNotes(s.notes);
  });

  const out = path.resolve(__dirname, '..', 'Watching-Grokking-Happen.pptx');
  await pres.writeFile({fileName: out});
  if (SKILL) {
    const {applyTheme} = require(path.join(SKILL, 'scripts', 'apply_theme.js'));
    await applyTheme(out, THEME);
  }
  console.log('wrote', out);
})();
