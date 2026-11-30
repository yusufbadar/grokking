"""Builds the two hand-drawn figures used in the slides.

fig1.svg  Redraw of the paper's Figure 1 (left): train vs validation accuracy
          for a / b mod 97 trained on 50% of the data. Curve shapes follow the
          paper's text: train accuracy near 100% before 10^3 steps, little
          sign of generalization until 10^5, validation near 100% at 10^6.
ring.svg  Redraw of Figure 3 (right): numbers mod 97 on a ring where each
          neighbour is the previous number plus 8.
"""
import math

INK = "#1F2BE0"
PAPER = "#F0EBDE"
MONO = "DM Mono, ui-monospace, monospace"
SANS = "Hanken Grotesk, sans-serif"


def smooth(points):
    """Catmull-Rom spline through points, as an SVG path."""
    d = f"M{points[0][0]:.1f},{points[0][1]:.1f}"
    for i in range(len(points) - 1):
        p0 = points[max(i - 1, 0)]
        p1, p2 = points[i], points[i + 1]
        p3 = points[min(i + 2, len(points) - 1)]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f" C{c1[0]:.1f},{c1[1]:.1f} {c2[0]:.1f},{c2[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}"
    return d


def fig1():
    W, H = 1040, 600
    L, R, T, B = 96, 40, 60, 80
    pw, ph = W - L - R, H - T - B
    X = lambda lg: L + (lg - 1) / 5 * pw
    Y = lambda acc: T + ph - acc / 100 * ph
    train = [(1, 1), (1.6, 1.5), (2.0, 3), (2.2, 9), (2.35, 32), (2.5, 72), (2.65, 94), (2.8, 99), (3.0, 100), (4.0, 100), (5.0, 100), (6.0, 100)]
    val = [(1, 1), (2.0, 1), (3.0, 1.2), (4.0, 2), (4.7, 3.5), (5.0, 6), (5.2, 14), (5.35, 33), (5.5, 62), (5.65, 86), (5.8, 96), (6.0, 99)]
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="Training accuracy reaches 100 percent near one thousand steps. Validation accuracy stays near zero until about one hundred thousand steps and reaches nearly 100 percent at one million steps.">']
    # gridlines
    for acc in (0, 25, 50, 75, 100):
        y = Y(acc)
        o.append(f'<line x1="{L}" y1="{y:.1f}" x2="{L+pw}" y2="{y:.1f}" stroke="{INK}" stroke-opacity="{1 if acc == 0 else 0.16}" stroke-width="{1.5 if acc == 0 else 1}"/>')
        o.append(f'<text x="{L-16}" y="{y+6:.1f}" text-anchor="end" font-family="{MONO}" font-size="18" fill="{INK}">{acc}%</text>')
    for lg in range(1, 7):
        x = X(lg)
        o.append(f'<line x1="{x:.1f}" y1="{T}" x2="{x:.1f}" y2="{T+ph}" stroke="{INK}" stroke-opacity="0.16"/>')
        o.append(f'<text x="{x:.1f}" y="{T+ph+32}" text-anchor="middle" font-family="{MONO}" font-size="18" fill="{INK}">10<tspan dy="-8" font-size="13">{lg}</tspan></text>')
    o.append(f'<text x="{L+pw}" y="{T+ph+66}" text-anchor="end" font-family="{MONO}" font-size="16" fill="{INK}">optimization steps (log scale)</text>')
    # gap shading between memorized and generalized
    x0, x1 = X(2.8), X(5.9)
    o.append(f'<rect x="{x0:.1f}" y="{T}" width="{x1-x0:.1f}" height="{ph}" fill="{INK}" fill-opacity="0.07"/>')
    for lg, label in ((2.8, "MEMORIZED"), (5.9, "GENERALIZED")):
        x = X(lg)
        o.append(f'<line x1="{x:.1f}" y1="{T-14}" x2="{x:.1f}" y2="{T+ph}" stroke="{INK}" stroke-dasharray="5 5"/>')
        o.append(f'<text x="{x:.1f}" y="{T-24}" text-anchor="middle" font-family="{SANS}" font-weight="600" letter-spacing="2.5" font-size="15" fill="{INK}">{label}</text>')
    # arrow across the gap
    ya = Y(50)
    o.append(f'<line x1="{x0+12:.1f}" y1="{ya:.1f}" x2="{x1-12:.1f}" y2="{ya:.1f}" stroke="{INK}" stroke-width="2"/>')
    o.append(f'<path d="M{x1-12:.1f},{ya:.1f} l-14,-8 v16 z" fill="{INK}"/>')
    o.append(f'<path d="M{x0+12:.1f},{ya:.1f} l14,-8 v16 z" fill="{INK}"/>')
    o.append(f'<text x="{(x0+x1)/2:.1f}" y="{ya-24:.1f}" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="24" fill="{INK}">about 1000× more steps</text>')
    # curves
    tp = [(X(a), Y(b)) for a, b in train]
    vp = [(X(a), Y(b)) for a, b in val]
    o.append(f'<path d="{smooth(tp)}" fill="none" stroke="{INK}" stroke-opacity="0.6" stroke-width="3" stroke-dasharray="10 7"/>')
    o.append(f'<path d="{smooth(vp)}" fill="none" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/>')
    # direct labels
    o.append(f'<text x="{X(2.9):.1f}" y="{Y(100)+34:.1f}" font-family="{SANS}" font-weight="600" font-size="20" fill="{INK}" fill-opacity="0.8">training data</text>')
    o.append(f'<text x="{X(4.05):.1f}" y="{Y(2)-16:.1f}" font-family="{SANS}" font-weight="700" font-size="20" fill="{INK}">unseen data</text>')
    o.append("</svg>")
    return "\n".join(o)


def ring():
    p, step = 97, 8
    inv = pow(step, -1, p)  # position on the ring of number n is n * inv mod p
    S = 720
    c = S / 2
    r = 270
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}" width="{S}" height="{S}" role="img" aria-label="The numbers 0 to 96 placed on a circle. Each neighbour is the previous number plus 8.">']
    pos = {}
    for n in range(p):
        k = (n * inv) % p
        ang = 2 * math.pi * k / p - math.pi / 2
        pos[n] = (c + r * math.cos(ang), c + r * math.sin(ang), ang)
    # chords n -> n+8 (these are the ring's edges)
    d = " ".join(f"M{pos[n][0]:.1f},{pos[n][1]:.1f} L{pos[(n+step)%p][0]:.1f},{pos[(n+step)%p][1]:.1f}" for n in range(p))
    o.append(f'<path d="{d}" stroke="{INK}" stroke-opacity="0.45" stroke-width="1.5"/>')
    hi = {0, 8, 16, 24}
    for n in range(p):
        x, y, ang = pos[n]
        o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{6.5 if n in hi else 4.5}" fill="{INK}"/>')
        lx, ly = c + (r + 24) * math.cos(ang), c + (r + 24) * math.sin(ang)
        attrs = 'font-weight="500" fill-opacity="1"' if n in hi else 'fill-opacity="0.6"'
        o.append(f'<text x="{lx:.1f}" y="{ly+4.5:.1f}" text-anchor="middle" font-family="{MONO}" font-size="13" {attrs} fill="{INK}">{n}</text>')
    o.append(f'<text x="{c}" y="{c-10}" text-anchor="middle" font-family="{SANS}" font-weight="700" font-size="30" fill="{INK}">+8</text>')
    o.append(f'<text x="{c}" y="{c+24}" text-anchor="middle" font-family="{SANS}" font-weight="600" letter-spacing="2" font-size="14" fill="{INK}">PER STEP AROUND</text>')
    o.append("</svg>")
    return "\n".join(o)


if __name__ == "__main__":
    open("fig1.svg", "w").write(fig1())
    open("ring.svg", "w").write(ring())
    print("ok")
