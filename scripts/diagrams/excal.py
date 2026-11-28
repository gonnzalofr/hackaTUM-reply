#!/usr/bin/env python3
"""Short JSON spec -> valid .excalidraw scene. Stdlib only, deterministic.

    excal.py SPEC.json OUT.excalidraw     (SPEC "-" reads stdin)
    excal.py --check FILE.excalidraw      (structure check only)

Repo copy of the excalidraw-diagram skill's generator. Differences from the skill: the output is
written pretty-printed (indent=1) so a status change shows up as a small diff in git. The colours
are read from color-palette.md in this folder.

The spec says WHAT (sections, nodes, arrows, roles); this script owns ids, seeds, versions,
fractional `index`, bound text, bindings and layout. Colours come from color-palette.md next
to this file, by role name (the row's first word: primary, secondary, tertiary, start, end,
warning, decision, ai, inactive, error), plus aliases below.

Spec (every key optional unless marked):
  title, sub        top-of-canvas heading and subheading
  legend            {role: "meaning"}: a row of colour chips
  cols              sections per row (default 3; a section with "br": true starts a new row); rows are
                    left-aligned, sections in a row get the row's height. gap (default 32); ngap =
                    space between nodes (default 22; per section too)
  sections[]        id*, t (title), sub, role (tint of the region), layout ("col" | "row" | N = grid
                    with N columns; default col), wrap (chars per line, default 24), fs (font size,
                    default 16), x/y (absolute, leaves the rows), frame (true = a real Excalidraw
                    frame instead of a tinted rectangle), nodes[]
  nodes[]           a string (the label) or {id, t, role, shape: rect|ellipse|diamond|text, w, h, fs,
                    at: [x, y] (relative to the section; leaves the flow)}. Default role: secondary.
                    shape "text" = free-floating text, no container.
  arrows[]          [from, to] | [from, to, "label"] | {from, to, t, dash, role, bend}; bend = px of
                    sideways curve. Colour = the source node's stroke.
  texts[]           {t, x, y, size, role: title|subtitle|body|<hex>}
"""
import json
import math
import re
import sys
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
FONT, LH, CW = 3, 1.2, 0.6          # Cascadia: line height 1.2; advance ~0.6 em (conservative)
ALIAS = {"done": "end", "ok": "end", "doing": "start", "todo": "inactive", "off": "inactive",
         "problem": "error", "bad": "error", "warn": "warning", "neutral": "primary"}
B62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"


# ---------- palette ----------
def load_palette(path=HERE / "color-palette.md"):
    shapes, text = {}, {}
    for line in Path(path).read_text().splitlines():
        m = re.match(r"\|\s*([^|]+?)\s*\|\s*`(#[0-9a-fA-F]{6})`\s*\|\s*`(#[0-9a-fA-F]{6})`", line)
        if m:
            shapes[m[1].lower().split("/")[0].strip()] = (m[2], m[3])
            continue
        m = re.match(r"\|\s*([^|]+?)\s*\|\s*`(#[0-9a-fA-F]{6})`\s*\|", line)
        if m:
            text[m[1].lower().split("/")[0].strip()] = m[2]
    need_t = {"title", "subtitle", "body", "on light fills", "on dark fills", "canvas background"}
    if len(shapes) < 5 or not need_t <= set(text):
        raise SystemExit(f"palette {path}: parsed shapes={sorted(shapes)} text={sorted(text)}")
    return shapes, text


def lum(h):
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def tint(h, k=0.88):
    c = [int(int(h[i:i + 2], 16) * (1 - k) + 255 * k) for i in (1, 3, 5)]
    return "#%02x%02x%02x" % tuple(c)


# ---------- fractional index ----------
def index_key(n):
    """n-th integer-only fractional index: a0..az, b00..bzz, c000.. (strictly increasing)."""
    k = 1
    while n >= 62 ** k:
        n -= 62 ** k
        k += 1
    d = ""
    for _ in range(k):
        d = B62[n % 62] + d
        n //= 62
    return chr(96 + k) + d


def index_ok(s):
    if not isinstance(s, str) or not s or not "a" <= s[0] <= "z":
        return False
    il = ord(s[0]) - 96 + 1
    if len(s) < il or any(c not in B62 for c in s):
        return False
    return not s[il:].endswith("0")


# ---------- text ----------
def wrap(text, maxc):
    out = []
    for para in str(text).split("\n"):
        cur = ""
        for w in para.split(" "):
            if cur and len(cur) + 1 + len(w) > maxc:
                out.append(cur)
                cur = w
            else:
                cur = (cur + " " + w) if cur else w
        out.append(cur)
    return out


def measure(lines, fs):
    return max(len(l) for l in lines) * CW * fs, len(lines) * fs * LH


# ---------- builder ----------
class Scene:
    def __init__(self):
        self.els, self.byid = [], {}

    def add(self, typ, id_, x, y, w, h, **kw):
        if id_ in self.byid:
            raise SystemExit(f"duplicate element id {id_!r}")
        crc = zlib.crc32(id_.encode())
        e = {"id": id_, "type": typ, "x": round(x, 2), "y": round(y, 2), "width": round(w, 2),
             "height": round(h, 2), "angle": 0, "strokeColor": "#1e3a5f",
             "backgroundColor": "transparent", "fillStyle": "solid", "strokeWidth": 2,
             "strokeStyle": "solid", "roughness": 0, "opacity": 100, "groupIds": [],
             "frameId": None, "index": None, "roundness": None, "seed": crc,
             "version": 1, "versionNonce": crc ^ 0x5bd1e995, "isDeleted": False,
             "boundElements": None, "updated": 1700000000000, "link": None, "locked": False}
        e.update(kw)
        self.els.append(e)
        self.byid[id_] = e
        return e

    def bind(self, container, el_id, typ):
        container["boundElements"] = (container["boundElements"] or []) + [{"id": el_id, "type": typ}]

    def text(self, id_, x, y, lines, fs, color, align="left", container=None, original=None, frame=None):
        w, h = measure(lines, fs)
        return self.add("text", id_, x, y, w, h, strokeColor=color, strokeWidth=1,
                        text="\n".join(lines), originalText=original if original is not None else "\n".join(lines),
                        fontSize=fs, fontFamily=FONT, textAlign=align,
                        verticalAlign="middle" if container else "top", containerId=container,
                        autoResize=True, lineHeight=LH, frameId=frame)

    def finish(self, bg):
        for i, e in enumerate(self.els):
            e["index"] = index_key(i)
        return {"type": "excalidraw", "version": 2, "source": "excal.py", "elements": self.els,
                "appState": {"viewBackgroundColor": bg, "gridModeEnabled": False}, "files": {}}


def build(spec, palette=None):
    shapes, tcol = palette or load_palette()

    def role(r, default):
        r = ALIAS.get(r or default, r or default)
        if r not in shapes:
            raise SystemExit(f"unknown role {r!r}; use one of {sorted(shapes)} or {sorted(ALIAS)}")
        return shapes[r]

    def txtcol(r):
        return {"title": tcol["title"], "subtitle": tcol["subtitle"], "body": tcol["body"]}.get(r, r or tcol["body"])

    S = Scene()
    gap = spec.get("gap", 32)
    PAD, HEAD = 20, 0
    y0 = 0.0
    if spec.get("title"):
        S.text("title", 0, y0, [spec["title"]], 28, tcol["title"])
        y0 += 28 * LH + 8
    if spec.get("sub"):
        S.text("sub", 0, y0, wrap(spec["sub"], 140), 16, tcol["body"])
        y0 += 16 * LH * len(wrap(spec["sub"], 140)) + 14
    if spec.get("legend"):
        x = 0.0
        for r, label in spec["legend"].items():
            fill, stroke = role(r, "primary")
            S.add("rectangle", f"legend:{r}", x, y0, 20, 20, backgroundColor=fill, strokeColor=stroke,
                  roundness={"type": 3}, strokeStyle="dashed" if ALIAS.get(r, r) == "inactive" else "solid")
            lines = [label]
            S.text(f"legend:{r}~t", x + 28, y0 + 1, lines, 14, tcol["body"])
            x += 28 + measure(lines, 14)[0] + 28
        y0 += 20 + 24

    # --- measure sections and nodes ---
    secs = []
    for si, sp in enumerate(spec.get("sections", [])):
        sid = sp.get("id") or f"s{si}"
        sec = {"id": sid, "sp": sp, "fs": sp.get("fs", 16), "wrap": sp.get("wrap", 24), "nodes": [],
               "ngap": sp.get("ngap", spec.get("ngap", 22))}
        for ni, nd in enumerate(sp.get("nodes", [])):
            nd = {"t": nd} if isinstance(nd, str) else dict(nd)
            n = {"id": nd.get("id") or f"{sid}.{ni}", "label": nd.get("t", ""), "role": nd.get("role") or "secondary",
                 "shape": nd.get("shape", "rect"), "fs": nd.get("fs", sec["fs"]), "at": nd.get("at"),
                 "fw": nd.get("w"), "fh": nd.get("h"), "sec": sec}
            n["lines"] = wrap(n["label"], sec["wrap"]) if n["label"] != "" else [""]
            tw, th = measure(n["lines"], n["fs"])
            if n["shape"] == "text":
                n["w"], n["h"] = n["fw"] or tw, n["fh"] or th
            else:
                k = {"rect": (1, 1), "ellipse": (1.4, 1.5), "diamond": (1.9, 2.0)}[n["shape"]]
                n["w"] = max(n["fw"] or 70, (tw + 28) * k[0])      # an explicit w never clips the text
                n["h"] = max(n["fh"] or 40, (th + 20) * k[1])
            sec["nodes"].append(n)
        sec["tfs"] = 20
        sec["title_lines"] = wrap(sp["t"], 10 ** 6) if sp.get("t") else []
        sec["sub_lines"] = wrap(sp["sub"], 10 ** 6) if sp.get("sub") else []
        head = 0.0
        if sec["title_lines"]:
            head += 20 * LH * len(sec["title_lines"]) + 4
        if sec["sub_lines"]:
            head += 14 * LH * len(sec["sub_lines"]) + 4
        sec["head"] = 0 if sp.get("frame") else head + (8 if head else 0)
        secs.append(sec)

    def flow(sec):
        return [n for n in sec["nodes"] if not n["at"]]

    def natural(sec):
        lay = sec["sp"].get("layout", "col")
        fl, NGAP = flow(sec), sec["ngap"]
        cw = ch = 0.0
        if fl:
            if lay == "col":
                cw = max(n["w"] for n in fl)
                ch = sum(n["h"] for n in fl) + NGAP * (len(fl) - 1)
            else:
                ncol = len(fl) if lay == "row" else int(lay)
                rows = [fl[i:i + ncol] for i in range(0, len(fl), ncol)]
                cellw, cellh = max(n["w"] for n in fl), max(n["h"] for n in fl)
                if lay == "row":
                    cw = sum(n["w"] for n in fl) + NGAP * (len(fl) - 1)
                    ch = cellh
                else:
                    cw = ncol * cellw + NGAP * (ncol - 1)
                    ch = len(rows) * cellh + NGAP * (len(rows) - 1)
        for n in sec["nodes"]:
            if n["at"]:
                cw, ch = max(cw, n["at"][0] + n["w"]), max(ch, n["at"][1] + n["h"])
        tw = max([measure([l], 20)[0] for l in sec["title_lines"]] + [measure([l], 14)[0] for l in sec["sub_lines"]] + [0])
        return max(cw, tw) + 2 * PAD, sec["head"] + ch + 2 * PAD

    def place(sec, X, Y, W, H):
        sec["box"] = (X, Y, W, H)
        lay = sec["sp"].get("layout", "col")
        top, left, inner = Y + PAD + sec["head"], X + PAD, W - 2 * PAD
        fl, NGAP = flow(sec), sec["ngap"]
        if lay == "col":
            y = top
            for n in fl:
                if n["shape"] != "text" and not n["fw"]:
                    n["w"] = inner
                n["x"], n["y"] = (left if n["shape"] == "text" else left + (inner - n["w"]) / 2), y
                y += n["h"] + NGAP
        elif fl:
            ncol = len(fl) if lay == "row" else int(lay)
            cellw, cellh = max(n["w"] for n in fl), max(n["h"] for n in fl)
            if lay == "row":
                total = sum(n["w"] for n in fl) + NGAP * (len(fl) - 1)
                x = left + (inner - total) / 2
                for n in fl:
                    n["h"] = max(n["fh"] or 0, cellh)
                    n["x"], n["y"] = x, top
                    x += n["w"] + NGAP
            else:
                total = ncol * cellw + NGAP * (ncol - 1)
                for i, n in enumerate(fl):
                    n["w"], n["h"] = n["fw"] or cellw, n["fh"] or cellh
                    n["x"] = left + (inner - total) / 2 + (i % ncol) * (cellw + NGAP)
                    n["y"] = top + (i // ncol) * (cellh + NGAP)
        for n in sec["nodes"]:
            if n["at"]:
                n["x"], n["y"] = left + n["at"][0], top + n["at"][1]

    # --- section rows: `cols` sections per row, or a row break at a section with "br": true ---
    ncols = max(1, spec.get("cols", 3))
    nat = {s["id"]: natural(s) for s in secs}
    rows, cur = [], []
    for s in secs:
        if "x" in s["sp"] and "y" in s["sp"]:
            place(s, s["sp"]["x"], s["sp"]["y"], *nat[s["id"]])
            continue
        if cur and (len(cur) >= ncols or s["sp"].get("br")):
            rows.append(cur)
            cur = []
        cur.append(s)
    if cur:
        rows.append(cur)
    Y = y0
    for row in rows:
        rh, X = max(nat[s["id"]][1] for s in row), 0.0
        for s in row:
            place(s, X, Y, nat[s["id"]][0], rh)
            X += nat[s["id"]][0] + gap
        Y += rh + gap

    # --- emit sections and nodes ---
    nodes = {}
    for s in secs:
        sp = s["sp"]
        X, Y, W, H = s["box"]
        fill, stroke = role(sp.get("role"), "body") if sp.get("role") else (None, tcol["body"])
        bgc = tint(fill) if fill else tint(tcol["body"], 0.93)
        frame = None
        if sp.get("frame"):
            frame = f"sec:{s['id']}"
        else:
            S.add("rectangle", f"sec:{s['id']}", X, Y, W, H, backgroundColor=bgc, strokeColor=tint(stroke, 0.4),
                  strokeWidth=1, roundness={"type": 3})
            if s["title_lines"]:
                S.text(f"sec:{s['id']}~t", X + PAD, Y + PAD * 0.8, s["title_lines"], 20, stroke)
            if s["sub_lines"]:
                S.text(f"sec:{s['id']}~s", X + PAD, Y + PAD * 0.8 + 20 * LH * len(s["title_lines"]) + 4,
                       s["sub_lines"], 14, tcol["body"])
        for n in s["nodes"]:
            if n["id"] in nodes or f"sec:{n['id']}" in S.byid:
                raise SystemExit(f"duplicate node id {n['id']!r}")
            nodes[n["id"]] = n
            if n["shape"] == "text":
                r = n["role"]
                col = tcol["body"] if r == "secondary" else txtcol(r) if r in ("title", "subtitle", "body") else role(r, "primary")[1]
                el = S.text(n["id"], n["x"], n["y"], n["lines"], n["fs"], col, "left", original=n["label"], frame=frame)
                n["el"] = el
                continue
            fill_n, stroke_n = role(n["role"], "secondary")
            el = S.add({"rect": "rectangle"}.get(n["shape"], n["shape"]), n["id"], n["x"], n["y"], n["w"], n["h"],
                       backgroundColor=fill_n, strokeColor=stroke_n, frameId=frame,
                       strokeStyle="dashed" if ALIAS.get(n["role"], n["role"]) == "inactive" else "solid",
                       roundness={"rect": {"type": 3}, "diamond": {"type": 2}, "ellipse": None}[n["shape"]])
            n["el"] = el
            if n["label"] != "":
                tw, th = measure(n["lines"], n["fs"])
                tc = tcol["on dark fills"] if lum(fill_n) < 0.5 else tcol["on light fills"]
                S.text(f"{n['id']}~t", n["x"] + (n["w"] - tw) / 2, n["y"] + (n["h"] - th) / 2, n["lines"], n["fs"], tc,
                       "center", container=n["id"], original=n["label"], frame=frame)
                S.bind(el, f"{n['id']}~t", "text")
        if frame:
            S.add("frame", frame, X, Y, W, H, strokeColor=tint(stroke, 0.3), backgroundColor="transparent",
                  strokeWidth=1, name=sp.get("t", ""))

    for i, t in enumerate(spec.get("texts", [])):
        S.text(f"text{i}", t.get("x", 0), t.get("y", 0), wrap(t["t"], 10 ** 6), t.get("size", 16),
               txtcol(t.get("role")))

    # --- arrows ---
    for i, a in enumerate(spec.get("arrows", [])):
        a = {"from": a[0], "to": a[1], "t": a[2] if len(a) > 2 else None} if isinstance(a, list) else dict(a)
        try:
            n1, n2 = nodes[a["from"]], nodes[a["to"]]
        except KeyError as k:
            raise SystemExit(f"arrow {a}: no node {k}")
        aid = f"arrow:{a['from']}>{a['to']}" + (f"#{i}" if f"arrow:{a['from']}>{a['to']}" in S.byid else "")
        c1 = (n1["x"] + n1["w"] / 2, n1["y"] + n1["h"] / 2)
        c2 = (n2["x"] + n2["w"] / 2, n2["y"] + n2["h"] / 2)
        dx, dy = c2[0] - c1[0], c2[1] - c1[1]
        G = 3
        if abs(dx) / ((n1["w"] + n2["w"]) / 2) >= abs(dy) / ((n1["h"] + n2["h"]) / 2):
            sgn = 1 if dx >= 0 else -1
            lo, hi = max(n1["y"], n2["y"]), min(n1["y"] + n1["h"], n2["y"] + n2["h"])
            ym = (lo + hi) / 2 if hi > lo else None
            p1 = (n1["x"] + (n1["w"] if sgn > 0 else 0) + sgn * G, ym if ym is not None else c1[1])
            p2 = (n2["x"] + (0 if sgn > 0 else n2["w"]) - sgn * G, ym if ym is not None else c2[1])
        else:
            sgn = 1 if dy >= 0 else -1
            lo, hi = max(n1["x"], n2["x"]), min(n1["x"] + n1["w"], n2["x"] + n2["w"])
            xm = (lo + hi) / 2 if hi > lo else None
            p1 = (xm if xm is not None else c1[0], n1["y"] + (n1["h"] if sgn > 0 else 0) + sgn * G)
            p2 = (xm if xm is not None else c2[0], n2["y"] + (0 if sgn > 0 else n2["h"]) - sgn * G)
        pts = [[0, 0], [round(p2[0] - p1[0], 2), round(p2[1] - p1[1], 2)]]
        bend = a.get("bend")
        if bend:
            L = math.hypot(*pts[1]) or 1
            pts.insert(1, [round(pts[1][0] / 2 - pts[1][1] / L * bend, 2), round(pts[1][1] / 2 + pts[1][0] / L * bend, 2)])
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        col = role(a.get("role"), n1["role"])[1] if a.get("role") else (n1["el"]["strokeColor"])
        el = S.add("arrow", aid, p1[0], p1[1], max(xs) - min(xs), max(ys) - min(ys), strokeColor=col,
                   points=pts, lastCommittedPoint=None, elbowed=False, startArrowhead=None, endArrowhead="arrow",
                   strokeStyle="dashed" if a.get("dash") else "solid", roundness={"type": 2} if bend else None,
                   startBinding={"elementId": n1["id"], "focus": 0, "gap": G},
                   endBinding={"elementId": n2["id"], "focus": 0, "gap": G})
        S.bind(n1["el"], aid, "arrow")
        S.bind(n2["el"], aid, "arrow")
        if a.get("t"):
            lines = wrap(a["t"], 18)
            tw, th = measure(lines, 14)
            if math.hypot(*pts[-1]) < (tw if abs(pts[-1][0]) > abs(pts[-1][1]) else th) + 8:
                print(f"warning: arrow {a['from']}>{a['to']} is too short for its label; raise ngap or drop the label", file=sys.stderr)
            m = pts[1] if bend else [pts[1][0] / 2, pts[1][1] / 2]
            mx, my = p1[0] + m[0], p1[1] + m[1]
            S.text(f"{aid}~t", mx - tw / 2, my - th / 2, lines, 14, col, "center", container=aid, original=a["t"])
            S.bind(el, f"{aid}~t", "text")
    return S.finish(tcol["canvas background"])


# ---------- structure check ----------
def check(scene):
    """List of problems; empty = sound. Mirrors what Excalidraw's restore() would silently repair."""
    errs, els = [], scene.get("elements", [])
    by = {}
    for e in els:
        if e["id"] in by:
            errs.append(f"duplicate id {e['id']}")
        by[e["id"]] = e
    prev = None
    for e in els:
        ix = e.get("index")
        if not index_ok(ix):
            errs.append(f"{e['id']}: malformed index {ix!r}")
        elif prev is not None and not ix > prev:
            errs.append(f"{e['id']}: index {ix!r} not above previous {prev!r}")
        prev = ix if index_ok(ix) else prev
        for k in ("x", "y", "width", "height"):
            if not isinstance(e.get(k), (int, float)) or not math.isfinite(e[k]):
                errs.append(f"{e['id']}: bad {k}")
        for b in e.get("boundElements") or []:
            t = by.get(b["id"])
            if t is None:
                errs.append(f"{e['id']}: boundElements names missing {b['id']}")
            elif b["type"] == "text" and t.get("containerId") != e["id"]:
                errs.append(f"{b['id']}: containerId does not point back to {e['id']}")
            elif b["type"] == "arrow" and e["id"] not in [(t.get(s) or {}).get("elementId") for s in ("startBinding", "endBinding")]:
                errs.append(f"{b['id']}: arrow not bound to {e['id']}")
        if e["type"] == "text" and e.get("containerId"):
            c = by.get(e["containerId"])
            if c is None or {"id": e["id"], "type": "text"} not in (c.get("boundElements") or []):
                errs.append(f"{e['id']}: container {e['containerId']} missing or does not list it")
        if e["type"] == "arrow":
            for s in ("startBinding", "endBinding"):
                bd = e.get(s)
                if bd and (bd["elementId"] not in by or {"id": e["id"], "type": "arrow"} not in (by[bd["elementId"]].get("boundElements") or [])):
                    errs.append(f"{e['id']}: {s} to {bd['elementId']} not mirrored")
        if e.get("frameId") and by.get(e["frameId"], {}).get("type") != "frame":
            errs.append(f"{e['id']}: frameId {e['frameId']} is not a frame")
    return errs


def main(argv):
    if len(argv) == 3 and argv[1] == "--check":
        errs = check(json.loads(Path(argv[2]).read_text()))
        print("\n".join(errs) or f"OK {argv[2]}")
        return 1 if errs else 0
    if len(argv) != 3:
        print(__doc__)
        return 2
    spec = json.loads(sys.stdin.read() if argv[1] == "-" else Path(argv[1]).read_text())
    scene = build(spec)
    errs = check(scene)
    if errs:
        print("excal.py produced an invalid scene:\n" + "\n".join(errs), file=sys.stderr)
        return 1
    Path(argv[2]).write_text(json.dumps(scene, ensure_ascii=False, indent=1) + "\n")
    xs = [e["x"] + e["width"] for e in scene["elements"]]
    ys = [e["y"] + e["height"] for e in scene["elements"]]
    print(f"wrote {argv[2]}: {len(scene['elements'])} elements, ~{int(max(xs))}x{int(max(ys))} px")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
