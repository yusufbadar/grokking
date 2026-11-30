"""Assemble presentation/index.html from deck.src.html and the figures."""
import pathlib, shutil
import make_svgs

here = pathlib.Path(__file__).parent
root = here.parent
src = (here / "deck.src.html").read_text()

# Slide 5: what +45% per point of data compounds to, relative to 30% of the data.
CELLS = 14
fracs = [30, 29, 28, 27, 26, 25]
bars, ticks = [], []
for i, f in enumerate(fracs):
    mult = 1.45 ** i
    on = round(mult * 2)  # one cell = 0.5x
    cells = "".join('<div class="cell on"></div>' if c < on else '<div class="cell"></div>' for c in range(CELLS))
    label = f"{mult:.1f}×" if mult < 9.95 else f"{mult:.0f}×"
    if i == 0:
        label = "1×"
    elif i == 1:
        label = "1.45×"
    bottom = on / CELLS * 100
    bars.append(f'<div class="stack">{cells}<div class="val" style="bottom:calc({bottom:.1f}% + 10px)">{label}</div></div>')
    ticks.append(f"<div>{f}%</div>")

out = (src.replace("{{FIG1}}", make_svgs.fig1())
          .replace("{{RING}}", make_svgs.ring())
          .replace("{{BARS}}", "".join(bars))
          .replace("{{TICKS}}", "".join(ticks)))
assert "{{" not in out
(root / "index.html").write_text(out)
pub = root.parent / "public" / "slides"
pub.mkdir(parents=True, exist_ok=True)
shutil.copy(root / "index.html", pub / "index.html")
print("wrote", root / "index.html", "and", pub / "index.html")
