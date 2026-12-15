"""Paint procedural artwork sprites (kept as a generator/reference).

The currently shipped assets/ artwork is supplied custom artwork;
running this script would overwrite it with procedural paintings in
the same filenames. It is retained so the earlier sprite style can
be regenerated or used as a base for new artwork.

Generated artwork services are not assumed to exist, so the sprites in
assets/ are painted procedurally with Pillow at 3x supersampling:
gradient fills, speckle texture, veins, rim light, soft alpha edges —
deliberately avoiding the flat-glyph look of a single vector path.
Variants differ by seed (bend, asymmetry, colourway) so particles
don't stamp one identical image.

Run from the repo root:  python tools/make-sprites.py
Requires Pillow (pip install pillow).
"""

import math
import os
import random

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "assets")
FINAL = 256
SS = 3  # supersampling factor
S = FINAL * SS


def clamp(v):
    return max(0, min(255, int(round(v))))


def shade(color, factor):
    return tuple(clamp(c * factor) for c in color)


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def vertical_gradient(stops):
    """stops: [(position_0_to_1, (r, g, b)), ...] top to bottom."""
    img = Image.new("RGB", (S, S))
    draw = ImageDraw.Draw(img)
    for y in range(S):
        t = y / (S - 1)
        for i in range(len(stops) - 1):
            p0, c0 = stops[i]
            p1, c1 = stops[i + 1]
            if p0 <= t <= p1:
                local = 0 if p1 == p0 else (t - p0) / (p1 - p0)
                col = lerp(c0, c1, local)
                break
        else:
            col = stops[-1][1]
        draw.line([(0, y), (S, y)], fill=col)
    return img


def quad_point(p0, pc, p1, t):
    x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * pc[0] + t ** 2 * p1[0]
    y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * pc[1] + t ** 2 * p1[1]
    return (x, y)


def scale_points(points):
    return [(x * SS, y * SS) for (x, y) in points]


def mask_from_polygon(points256):
    mask = Image.new("L", (S, S), 0)
    draw = ImageDraw.Draw(mask)
    draw.polygon(scale_points(points256), fill=255)
    return mask.filter(ImageFilter.GaussianBlur(1.1))


def apply_fill(fill_rgb, mask):
    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    out.paste(fill_rgb, (0, 0), mask)
    return out


def finish(out):
    return out.resize((FINAL, FINAL), Image.LANCZOS)


def add_speckles(draw, rng, x_range, y_range, base_color, count=800):
    for _ in range(count):
        x = rng.uniform(*x_range) * SS
        y = rng.uniform(*y_range) * SS
        r = rng.uniform(0.6, 2.0) * SS
        factor = 0.82 if rng.random() < 0.5 else 1.15
        alpha = rng.uniform(0.08, 0.22)
        col = shade(base_color, factor)
        draw.ellipse([x - r, y - r, x + r, y + r], fill=col)


# ---------------- Leaf ----------------

def leaf_geometry(rng):
    bend = (rng.random() * 2 - 1) * 18
    p0 = (128, 218)
    pc = (128 + bend * 0.4, 140)
    p2 = (128 + bend, 34)
    maxw = 34 + rng.random() * 6
    phase = rng.random() * 6.28
    left, right, samples = [], [], []
    steps = 40
    for i in range(steps + 1):
        t = i / steps
        spine = quad_point(p0, pc, p2, t)
        ahead = quad_point(p0, pc, p2, min(1.0, t + 0.01))
        tx, ty = ahead[0] - spine[0], ahead[1] - spine[1]
        norm = math.hypot(tx, ty) or 1.0
        nx, ny = -ty / norm, tx / norm
        width = maxw * (math.sin(math.pi * (0.12 + 0.78 * t)) ** 0.8)
        width *= 1 + 0.15 * math.sin(t * 30 + phase)
        width = max(width, 1.5)
        left.append((spine[0] - nx * width, spine[1] - ny * width))
        right.append((spine[0] + nx * width, spine[1] + ny * width))
        samples.append((spine, (nx, ny), width, (tx / norm, ty / norm)))
    polygon = left + right[::-1]
    return polygon, samples


def paint_leaf(seed, colors):
    rng = random.Random(seed)
    polygon, samples = leaf_geometry(rng)
    tip_col, mid_col, base_col = colors
    grad = vertical_gradient([(0, tip_col), (0.55, mid_col), (1, base_col)])
    draw = ImageDraw.Draw(grad)

    add_speckles(draw, rng, (72, 184), (30, 220), mid_col, count=500)

    # Side veins first (under the centre vein).
    draw.line  # silence linters
    vein_col = shade(base_col, 0.62)
    for idx in (10, 18, 26, 33):
        spine, normal, width, tangent = samples[idx]
        for side in (-1, 1):
            end = (
                (spine[0] + side * normal[0] * width * 0.82 + tangent[0] * width * 0.3) * SS,
                (spine[1] + side * normal[1] * width * 0.82 + tangent[1] * width * 0.3) * SS,
            )
            draw.line([(spine[0] * SS, spine[1] * SS), end], fill=vein_col, width=2 * SS // 2)

    # Centre vein along the spine.
    spine_pts = [(s[0][0] * SS, s[0][1] * SS) for s in samples]
    draw.line(spine_pts, fill=shade(base_col, 0.5), width=2 * SS, joint="curve")

    mask = mask_from_polygon(polygon)
    out = apply_fill(grad, mask)

    odraw = ImageDraw.Draw(out)
    closed = scale_points(polygon + [polygon[0]])
    odraw.line(closed, fill=shade(tip_col, 1.25) + (110,), width=2 * SS // 2, joint="curve")

    # Stem continuing past the base, opposite the tip direction.
    base_spine, _, _, tangent = samples[0]
    stem_end = (base_spine[0] - tangent[0] * 30, base_spine[1] - tangent[1] * 30)
    odraw.line(
        [(base_spine[0] * SS, base_spine[1] * SS), (stem_end[0] * SS, stem_end[1] * SS)],
        fill=(111, 69, 37, 255),
        width=3 * SS,
    )
    return finish(out)


# ---------------- Petal ----------------

def cubic_point(p0, p1, p2, p3, t):
    x = (1 - t) ** 3 * p0[0] + 3 * (1 - t) ** 2 * t * p1[0] + 3 * (1 - t) * t ** 2 * p2[0] + t ** 3 * p3[0]
    y = (1 - t) ** 3 * p0[1] + 3 * (1 - t) ** 2 * t * p1[1] + 3 * (1 - t) * t ** 2 * p2[1] + t ** 3 * p3[1]
    return (x, y)


def petal_geometry(rng):
    """Sakura petal outline (256-px space): a broad fan widening toward
    the top, two rounded lobes with a shallow notch between them, and a
    soft point at the base. Returns (polygon, base_point, vein_targets).
    """
    s = 92
    cx, cy = 128, 126
    bend = (rng.random() * 2 - 1) * 10
    bottom = (cx + bend * 0.4, cy + s)
    left_lobe = (cx - 0.52 * s + bend, cy - 0.78 * s + rng.uniform(-4, 4))
    notch = (cx + bend * 0.7, cy - s * (0.66 + rng.random() * 0.12))
    right_lobe = (cx + 0.52 * s + bend, cy - 0.78 * s + rng.uniform(-4, 4))

    points = []
    segments = [
        (bottom, (cx - 0.78 * s + bend * 0.3, cy + 0.4 * s), (cx - 0.95 * s, cy - 0.32 * s), left_lobe),
        (left_lobe, (cx - 0.36 * s + bend * 0.8, cy - 1.02 * s), (cx - 0.1 * s + bend, cy - s), notch),
        (notch, (cx + 0.1 * s + bend, cy - s), (cx + 0.36 * s + bend * 0.8, cy - 1.02 * s), right_lobe),
        (right_lobe, (cx + 0.95 * s, cy - 0.32 * s), (cx + 0.78 * s + bend * 0.3, cy + 0.4 * s), bottom),
    ]
    for seg_index, (p0, p1, p2, p3) in enumerate(segments):
        steps = 16 if seg_index in (0, 3) else 10
        for i in range(steps + 1):
            if seg_index > 0 and i == 0:
                continue
            points.append(cubic_point(p0, p1, p2, p3, i / steps))

    vein_targets = [
        (left_lobe[0] + 12, left_lobe[1] + 20),
        (notch[0] - 10, notch[1] + 16),
        (notch[0] + 10, notch[1] + 16),
        (right_lobe[0] - 12, right_lobe[1] + 20),
    ]
    return points, bottom, vein_targets


def paint_petal(seed, base_color):
    rng = random.Random(seed)
    polygon, base, vein_targets = petal_geometry(rng)
    grad = vertical_gradient([
        (0, shade(base_color, 1.45)),
        (0.55, base_color),
        (1, shade(base_color, 0.78)),
    ])
    draw = ImageDraw.Draw(grad)

    # Blush deepening toward the base, then a soft blur pass.
    bx, by = base[0] * SS, (base[1] - 18) * SS
    br = 34 * SS
    draw.ellipse([bx - br, by - br * 0.7, bx + br, by + br * 0.7], fill=shade(base_color, 0.8))
    grad = grad.filter(ImageFilter.GaussianBlur(2 * SS))
    draw = ImageDraw.Draw(grad)

    # Curved veins fanning from the base to each lobe.
    vein_col = shade(base_color, 0.82)
    start = (base[0], base[1] - 14)
    for tx, ty in vein_targets:
        ctrl = ((start[0] + tx) / 2, (start[1] + ty) / 2 + 10)
        pts = [quad_point(start, ctrl, (tx, ty), i / 12) for i in range(13)]
        draw.line(
            [(px * SS, py * SS) for (px, py) in pts],
            fill=vein_col,
            width=2,
        )

    mask = mask_from_polygon(polygon)
    out = apply_fill(grad, mask)
    odraw = ImageDraw.Draw(out)
    closed = scale_points(polygon + [polygon[0]])
    odraw.line(closed, fill=shade(base_color, 1.5) + (120,), width=2, joint="curve")
    return finish(out)


# ---------------- Dandelion seed ----------------

def paint_seed(seed):
    rng = random.Random(seed)
    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ox, oy = 128 * SS, 104 * SS
    droop_base = 0.08 + rng.random() * 0.16
    len_base = (40 + rng.random() * 8) * SS

    hairs = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hairs)
    for _ in range(95):
        a = rng.uniform(-1.35, 1.35)
        length = len_base * (0.72 + 0.28 * math.cos(a)) * rng.uniform(0.75, 1.15)
        droop = droop_base * rng.uniform(0.7, 1.3)
        cxp = ox + math.sin(a) * length * 0.55
        cyp = oy - math.cos(a) * length * 0.55
        ex = ox + math.sin(a) * length * 1.08
        ey = oy - math.cos(a) * length * 0.82 + abs(a) * abs(a) * length * droop
        alpha = int(rng.uniform(28, 115))
        # Quadratic hair approximated by two segments.
        hd.line([(ox, oy), (cxp, cyp)], fill=(255, 255, 255, alpha), width=1)
        hd.line([(cxp, cyp), (ex, ey)], fill=(255, 255, 255, alpha), width=1)
    out.alpha_composite(hairs)

    draw = ImageDraw.Draw(out)
    # Stalk.
    seed_top = (128 * SS, 196 * SS)
    ctrl = (134 * SS, 150 * SS)
    stalk_pts = []
    for i in range(13):
        t = i / 12
        stalk_pts.append(quad_point((ox, oy), ctrl, seed_top, t))
    draw.line(stalk_pts, fill=(201, 177, 138, 240), width=3 * SS // 2, joint="curve")

    # Seed body: a small teardrop, gradient-filled and textured.
    cx256, cy256 = 128, 208
    points = []
    for i in range(28):
        ang = 2 * math.pi * i / 28
        rx = 7 * (1 - 0.35 * math.sin(ang))
        x = cx256 + math.cos(ang) * rx
        y = cy256 + math.sin(ang) * 14
        points.append((x, y))
    body_mask = mask_from_polygon(points)
    body_grad = vertical_gradient([(0, (201, 168, 106)), (1, (138, 106, 66))])
    out.paste(body_grad, (0, 0), body_mask)
    return finish(out)


# ---------------- Snowflake ----------------

def paint_snowflake(seed):
    rng = random.Random(seed)
    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    cx = cy = 128 * SS
    rot = rng.uniform(0, math.pi / 3)

    def branch(origin, angle, length, width, depth, color, taper=True):
        draw = ImageDraw.Draw(out)
        segments = 4
        pts = []
        for i in range(segments + 1):
            t = i / segments
            pts.append((origin[0] + math.cos(angle) * length * t,
                        origin[1] + math.sin(angle) * length * t))
        for i in range(segments):
            w = max(2, int(width * (1 - i / segments * (0.6 if taper else 0))))
            draw.line([pts[i], pts[i + 1]], fill=color, width=w)
        if depth <= 0:
            return
        for frac, blen_frac in ((0.45, 0.36), (0.65, 0.3), (0.82, 0.22)):
            bx = origin[0] + math.cos(angle) * length * frac
            by = origin[1] + math.sin(angle) * length * frac
            for side in (-1, 1):
                branch((bx, by), angle + side * 0.9, length * blen_frac,
                       max(2, width * 0.5), depth - 1, color)

    arm_len = 104 * SS
    for pass_index, (dx, dy, color, w_extra) in enumerate([
        (3, 3, (165, 195, 235, 150), 3),    # icy shadow pass
        (0, 0, (255, 255, 255, 255), 0),    # main pass
        (-2, -2, (235, 246, 255, 200), -2), # highlight pass
    ]):
        for i in range(6):
            angle = rot + i * math.pi / 3
            base_width = (7 if pass_index == 0 else 5 if pass_index == 1 else 2) * SS // SS + w_extra
            branch((cx + dx, cy + dy), angle, arm_len,
                   max(2, base_width), 1, color)

    # Centre hexagon.
    draw = ImageDraw.Draw(out)
    hex_pts = []
    for i in range(6):
        a = rot + i * math.pi / 3
        hex_pts.append((cx + math.cos(a) * 14 * SS, cy + math.sin(a) * 14 * SS))
    draw.polygon(hex_pts, fill=(255, 255, 255, 235))
    return finish(out)


def save(img, name):
    path = os.path.join(OUT_DIR, name)
    img.save(path)
    print(f"wrote {name} {img.size[0]}x{img.size[1]}")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)

    leaf_specs = [
        (11, ((232, 170, 110), (196, 106, 54), (140, 62, 38))),
        (23, ((238, 190, 90), (210, 130, 45), (150, 80, 35))),
        (37, ((200, 130, 80), (165, 92, 52), (110, 60, 40))),
    ]
    for i, (seed, colors) in enumerate(leaf_specs):
        save(paint_leaf(seed, colors), f"leaf-{i}.png")

    petal_colors = [(233, 180, 200), (226, 160, 190), (238, 195, 210)]
    for i, col in enumerate(petal_colors):
        save(paint_petal(100 + i * 17, col), f"petal-{i}.png")

    for i, seed in enumerate((51, 67)):
        save(paint_seed(seed), f"seed-{i}.png")

    save(paint_snowflake(7), "snowflake-0.png")
    print("done")


if __name__ == "__main__":
    main()
