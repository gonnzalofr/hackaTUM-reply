"""Generate the Vitruvian architecture + turn-sequence diagrams (light and dark)."""
import sys
from pathlib import Path

OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)

SKINS = {
    "light": dict(paper="#f9f9fa", paper2="#efeff0", ink=(40, 42, 48), inkhex="#282a30", muted="#62666d",
                  soft="#62666d", accent="#4e59be", accent_rgb=(78, 89, 190), link="#0067c7",
                  link_rgb=(0, 103, 199), backend="#ffffff", frame_fill=0.02),
    "dark": dict(paper="#0f1011", paper2="#141516", ink=(247, 248, 248), inkhex="#f7f8f8", muted="#8a8f98",
                 soft="#8a8f98", accent="#828fff", accent_rgb=(130, 143, 255), link="#4ea7fc",
                 link_rgb=(78, 167, 252), backend="#141516", frame_fill=0.04),
}
SANS = "'Inter', system-ui, sans-serif"
MONO = "'Geist Mono', ui-monospace, monospace"
SERIF = "'Instrument Serif', Georgia, serif"


def rgba(rgb, a):
    return f"rgba({rgb[0]},{rgb[1]},{rgb[2]},{a})"


class D:
    def __init__(self, s):
        self.s = s
        self.parts = []

    def add(self, x):
        self.parts.append(x)

    def ink(self, a):
        return rgba(self.s["ink"], a)

    # ---- primitives ----
    def label(self, cx, cy, text, color=None, bg=None):
        """Arrow label: mask centred at (cx, cy) (cy = mask centre)."""
        w = round(len(text) * 5.5 + 8)
        x = round(cx - w / 2)
        self.add(f'<rect x="{x}" y="{cy-6}" width="{w}" height="12" rx="2" fill="{bg or self.s["paper"]}"/>')
        self.add(f'<text x="{cx}" y="{cy+3}" fill="{color or self.s["soft"]}" font-size="8" font-family="{MONO}" '
                 f'text-anchor="middle" letter-spacing="0.06em">{text}</text>')

    def label_left_of(self, line_x, cy, text):
        w = round(len(text) * 5.5 + 8)
        self.label(line_x - 8 - w / 2, cy, text)

    def label_right_of(self, line_x, cy, text):
        w = round(len(text) * 5.5 + 8)
        self.label(line_x + 8 + w / 2, cy, text)

    def path(self, d, kind="muted", dashed=False, marker=True, open_marker=False, width=1.2):
        color = {"muted": self.s["muted"], "accent": self.s["accent"], "link": self.s["link"]}[kind]
        mid = {"muted": "arrow", "accent": "arrow-accent", "link": "arrow-link"}[kind]
        if open_marker:
            mid = "arrow-open"
        dash = ' stroke-dasharray="5,4"' if dashed else ""
        mk = f' marker-end="url(#{mid})"' if marker else ""
        self.add(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}"{dash}{mk}/>')

    def node(self, x, y, w, h, kind, name, sub, tag=None):
        s = self.s
        fill, stroke, dash = {
            "focal": (rgba(s["accent_rgb"], 0.08), s["accent"], ""),
            "backend": (s["backend"], self.ink(0.55), ""),
            "store": (self.ink(0.05), s["muted"], ""),
            "external": (rgba(s["link_rgb"], 0.06), s["link"], ""),
            "input": (self.ink(0.04), s["soft"], ""),
        }[kind]
        self.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{s["paper"]}"/>')
        self.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{fill}" stroke="{stroke}" stroke-width="1"{dash}/>')
        cx = x + w // 2
        if tag:
            tw = round(len(tag) * 5.4 + 10)
            self.add(f'<rect x="{x+8}" y="{y+6}" width="{tw}" height="12" rx="2" fill="none" stroke="{stroke}" stroke-opacity="0.45" stroke-width="0.8"/>')
            self.add(f'<text x="{x+8+tw/2}" y="{y+15}" fill="{stroke}" font-size="7" font-family="{MONO}" '
                     f'text-anchor="middle" letter-spacing="0.08em">{tag}</text>')
            ny = y + h // 2 + 6 if h >= 72 else y + h // 2 + 4
        else:
            ny = y + h // 2 - 2
        self.add(f'<text x="{cx}" y="{ny}" fill="{s["inkhex"]}" font-size="12" font-weight="600" '
                 f'font-family="{SANS}" text-anchor="middle">{name}</text>')
        self.add(f'<text x="{cx}" y="{ny+16}" fill="{s["muted"]}" font-size="9" font-family="{MONO}" '
                 f'text-anchor="middle">{sub}</text>')

    def zone(self, x, y, w, h, text):
        tw = round(len(text) * 5.3 + 12)
        self.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{self.ink(0.02)}" '
                 f'stroke="{self.ink(0.16)}" stroke-width="0.8" stroke-dasharray="4,4"/>')
        self.add(f'<rect x="{x+12}" y="{y+4}" width="{tw}" height="12" rx="2" fill="{self.s["paper"]}"/>')
        self.add(f'<text x="{x+12+tw/2}" y="{y+13}" fill="{self.s["soft"]}" font-size="7" font-family="{MONO}" '
                 f'text-anchor="middle" letter-spacing="0.14em">{text}</text>')

    def callout(self, lines, tx, ty, leader, dot, anchor="start"):
        s = self.s
        for i, ln in enumerate(lines):
            self.add(f'<text x="{tx}" y="{ty + i*18}" fill="{s["inkhex"]}" font-size="15" font-style="italic" '
                     f'font-family="{SERIF}" text-anchor="{anchor}">{ln}</text>')
        self.add(f'<path d="{leader}" fill="none" stroke="{self.ink(0.40)}" stroke-width="1" stroke-dasharray="4,3"/>')
        self.add(f'<circle cx="{dot[0]}" cy="{dot[1]}" r="2" fill="{s["inkhex"]}"/>')

    def legend(self, y, width, items):
        s = self.s
        self.add(f'<line x1="24" y1="{y-8}" x2="{width-24}" y2="{y-8}" stroke="{self.ink(0.10)}" stroke-width="0.8"/>')
        self.add(f'<text x="24" y="{y+12}" fill="{s["muted"]}" font-size="8" font-family="{MONO}" letter-spacing="0.14em">LEGEND</text>')
        x = 104
        for kind, text in items:
            if kind.startswith("node:"):
                k = kind[5:]
                fill, stroke = {
                    "focal": (rgba(s["accent_rgb"], 0.08), s["accent"]),
                    "backend": (s["backend"], self.ink(0.55)),
                    "store": (self.ink(0.05), s["muted"]),
                    "external": (rgba(s["link_rgb"], 0.06), s["link"]),
                    "input": (self.ink(0.04), s["soft"]),
                }[k]
                self.add(f'<rect x="{x}" y="{y+2}" width="16" height="12" rx="3" fill="{fill}" stroke="{stroke}" stroke-width="1"/>')
            else:
                k, _, mod = kind.partition("+")
                color = {"muted": s["muted"], "accent": s["accent"], "link": s["link"]}[k]
                mid = {"muted": "arrow", "accent": "arrow-accent", "link": "arrow-link"}[k]
                if mod == "open":
                    mid = "arrow-open"
                dash = ' stroke-dasharray="5,4"' if mod in ("dash", "open") else ""
                self.add(f'<line x1="{x}" y1="{y+8}" x2="{x+22}" y2="{y+8}" stroke="{color}" stroke-width="1.2"{dash} marker-end="url(#{mid})"/>')
            self.add(f'<text x="{x+28}" y="{y+12}" fill="{s["inkhex"]}" font-size="10" font-family="{SANS}">{text}</text>')
            x += 28 + round(len(text) * 6) + 28


def defs(s):
    return f'''<defs>
  <marker id="arrow" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="{s["muted"]}"/></marker>
  <marker id="arrow-accent" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="{s["accent"]}"/></marker>
  <marker id="arrow-link" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="{s["link"]}"/></marker>
  <marker id="arrow-open" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polyline points="0 0, 8 3, 0 6" fill="none" stroke="{s["muted"]}" stroke-width="1.2"/></marker>
</defs>'''


def page(s, slug, eyebrow, h1, title, desc, vb_w, vb_h, body, lede, vb_y=0):
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{title}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:ital,wght@0,400..700;1,400..700&family=Geist+Mono:wght@400;500&family=Instrument+Serif:ital@0;1&display=swap" rel="stylesheet">
  <style>
    *, *::before, *::after {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{
      font-family: {SANS};
      background: {s["paper"]};
      color: {s["inkhex"]};
      min-height: 100vh;
      display: flex; align-items: center; justify-content: center;
      padding: 3rem 1rem;
    }}
    .frame {{ max-width: {vb_w}px; width: 100%; min-width: 0; }}
    .diagram-container {{ width: 100%; overflow-x: auto; }}
    .eyebrow {{ font-family: {MONO}; font-size: 0.66rem; font-weight: 500; letter-spacing: 0.18em;
               text-transform: uppercase; color: {s["muted"]}; margin-bottom: 0.5rem; }}
    h1 {{ font-size: clamp(1.5rem, 2.4vw + 0.75rem, 2rem); font-weight: 600; letter-spacing: -0.022em;
         line-height: 1.15; margin-bottom: 0.5rem; }}
    .lede {{ color: {s["muted"]}; font-size: 0.9rem; max-width: 72ch; margin-bottom: 1.5rem; line-height: 1.5; }}
    svg {{ width: 100%; min-width: {vb_w}px; display: block; }}
    @media print {{
      .diagram-container {{ overflow-x: visible; }}
      svg {{ min-width: 0; }}
    }}
  </style>
</head>
<body>
  <div class="frame">
    <p class="eyebrow">{eyebrow}</p>
    <h1>{h1}</h1>
    <p class="lede">{lede}</p>
    <div class="diagram-container">
      <svg viewBox="0 {vb_y} {vb_w} {vb_h - vb_y}" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="{slug}-title {slug}-desc">
        <title id="{slug}-title">{title}</title>
        <desc id="{slug}-desc">{desc}</desc>
        {defs(s)}
        <rect x="0" y="{vb_y}" width="{vb_w}" height="{vb_h - vb_y}" fill="{s["paper"]}"/>
        {body}
      </svg>
    </div>
  </div>
</body>
</html>
'''


# ------------------------------------------------------------------ architecture
def architecture(s):
    d = D(s)
    W, H = 1280, 680
    d.zone(216, 160, 848, 416, "EC2 · DOCKER COMPOSE · EU-WEST-1")

    # arrows first
    d.path("M 184,244 H 256")                                   # SPA -> Caddy
    d.label(220, 226, "JSON · SSE")
    d.path("M 360,244 H 424")                                   # Caddy -> Hono
    d.label(392, 226, "/API")
    d.path("M 568,244 H 640", "accent")                         # Hono -> Loop
    d.label(604, 226, "TURN", s["accent"])
    d.path("M 816,244 H 1096", "link")                          # Loop -> Bedrock
    d.label(956, 226, "MESSAGES API")
    d.path("M 784,280 V 368")                                   # Loop -> Modes
    d.label_right_of(784, 324, "LOADS MODE")
    d.path("M 664,280 V 480")                                   # Loop -> Postgres
    d.label_left_of(664, 324, "TRANSCRIPT")
    d.path("M 544,280 V 480")                                   # Hono -> Postgres
    d.label_left_of(544, 440, "QUERIES")
    d.path("M 448,280 V 396 Q 448,404 440,404 H 392")           # Hono -> Ingestion
    d.label_left_of(448, 324, "UPLOAD")
    d.path("M 324,440 V 504 Q 324,512 332,512 H 424")           # Ingestion -> Postgres
    d.label(378, 498, "CHUNKS")
    d.path("M 856,404 H 920")                                   # Modes -> Side
    d.label(888, 386, "SOCRATIC")
    d.path("M 1048,404 H 1168 Q 1176,404 1176,396 V 280", "link")  # Side -> Bedrock
    d.label_right_of(1176, 340, "STRUCTURED")

    # nodes
    d.node(24, 208, 160, 72, "input", "React SPA", "teacher · student", "UI")
    d.node(256, 208, 104, 72, "backend", "Caddy", "HTTPS · sslip.io", "TLS")
    d.node(424, 208, 144, 72, "backend", "Hono API", "routes · demo gate", "API")
    d.node(640, 208, 176, 72, "focal", "Agent loop", "run-turn · guards · cap 6", "CORE")
    d.node(1096, 208, 160, 72, "external", "Bedrock", "Claude Haiku 5.5", "EXT")
    d.node(256, 368, 136, 72, "backend", "Ingestion", "PDF chunks · S3", "PDF")
    d.node(696, 368, 160, 72, "backend", "Mode modules", "5 modes · prompts · tools", "MODES")
    d.node(920, 368, 128, 72, "backend", "Side pipelines", "socratic · notes", "LLM")
    d.node(424, 480, 456, 64, "store", "Postgres 16", "transcript · roadmaps · answers · concept notes", "DB")

    # callouts (margins)
    d.callout(["code decides, the model phrases"], 872, 120, "M 868,124 Q 760,132 744,204", (744, 206))
    d.callout(["one Zod schema per tool,", "shared by tool and card"], 24, 336, "M 104,316 V 284", (104, 284))

    d.legend(612, W, [("node:focal", "Focal"), ("node:backend", "Service"), ("node:store", "Store"),
                      ("node:input", "Browser"), ("node:external", "External"),
                      ("accent", "Student turn"), ("link", "Model call"), ("muted", "Internal")])
    return W, H, "\n        ".join(d.parts)


# ------------------------------------------------------------------ sequence
def sequence(s):
    d = D(s)
    W, H = 1280, 760
    xs = dict(spa=152, srv=400, tool=648, bed=896, pg=1144)
    top, bottom = 96, 704

    # combined fragment first (behind everything)
    fx, fy, fw, fh = 72, 256, 1152, 328
    p = s["paper"].lstrip("#"); pr = [int(p[i:i+2], 16) for i in (0, 2, 4)]; a = s["frame_fill"]
    frame_bg = "#" + "".join(f"{round(c*(1-a) + k*a):02x}" for c, k in zip(pr, s["ink"]))
    d.add(f'<rect x="{fx}" y="{fy}" width="{fw}" height="{fh}" rx="4" fill="{d.ink(s["frame_fill"])}" stroke="{d.ink(0.22)}" stroke-width="1"/>')
    d.add(f'<rect x="{fx}" y="{fy}" width="40" height="16" rx="2" fill="{s["paper"]}" stroke="{d.ink(0.22)}" stroke-width="1"/>')
    d.add(f'<text x="{fx+20}" y="{fy+12}" fill="{s["muted"]}" font-size="8" font-family="{MONO}" text-anchor="middle" letter-spacing="0.12em">LOOP</text>')
    d.add(f'<text x="{fx+12}" y="{fy+36}" fill="{s["muted"]}" font-size="8" font-family="{MONO}" letter-spacing="0.04em">[≤ 6 calls]</text>')

    # lifelines
    for x in xs.values():
        d.add(f'<line x1="{x}" y1="{top}" x2="{x}" y2="{bottom}" stroke="{d.ink(0.20)}" stroke-width="1" stroke-dasharray="3,3"/>')

    # activation bars
    def bar(x, y1, y2):
        d.add(f'<rect x="{x-4}" y="{y1}" width="8" height="{y2-y1}" fill="{d.ink(0.06)}" stroke="{s["muted"]}" stroke-width="0.8"/>')
    bar(xs["srv"], 132, 684)
    bar(xs["bed"], 312, 368)
    bar(xs["tool"], 432, 488)
    bar(xs["pg"], 172, 196)
    bar(xs["pg"], 552, 576)
    bar(xs["pg"], 612, 636)

    L, R = xs["srv"] - 4, xs["srv"] + 4
    gap_sl = (xs["spa"] + xs["srv"]) // 2      # SPA–Server gap centre
    gap_st = (xs["srv"] + xs["tool"]) // 2     # Server–Tools gap centre
    gap_tb = (xs["tool"] + xs["bed"]) // 2     # Tools–Bedrock gap centre

    def msg(y, x1, x2, text, lx, kind="muted", dashed=False, open_marker=False, lcolor=None):
        d.path(f"M {x1},{y} H {x2}", kind, dashed, True, open_marker)
        inside = fy < y < fy + fh
        d.label(lx, y - 14, text, lcolor, frame_bg if inside else None)

    msg(140, xs["spa"], L, "POST /TURN", gap_sl)
    msg(180, R, xs["pg"] - 4, "LOCK · INPUT", gap_st)
    d.path(f"M {R},212 H 436 Q 444,212 444,220 V 224 Q 444,232 436,232 H {R}")
    d.label_right_of(444, 222, "COMPOSE PROMPT")
    msg(320, R, xs["bed"] - 4, "PROMPT + TOOLS", gap_st, "link")
    msg(360, xs["bed"] - 4, R, "TEXT · TOOL USE", gap_tb, dashed=True)
    msg(400, L, xs["spa"], "TEXT_DELTA", gap_sl, dashed=True, open_marker=True)
    msg(440, R, xs["tool"] - 4, "RUN TOOL", gap_st)
    msg(480, xs["tool"] - 4, R, "RESULT · CARD", gap_st, dashed=True)
    msg(520, L, xs["spa"], "TOOL_CARD", gap_sl, dashed=True, open_marker=True)
    msg(560, R, xs["pg"] - 4, "PERSIST", gap_st)
    msg(624, R, xs["pg"] - 4, "TURN_LOG", gap_st)
    msg(664, L, xs["spa"], "TURN_END", gap_sl, "accent", lcolor=s["accent"])

    # actors
    d.node(xs["spa"] - 88, 40, 176, 56, "input", "React SPA", "student's browser")
    d.node(xs["srv"] - 88, 40, 176, 56, "focal", "Server", "route + run-turn")
    d.node(xs["tool"] - 88, 40, 176, 56, "backend", "Mode tools", "ask_check · show_visual")
    d.node(xs["bed"] - 88, 40, 176, 56, "external", "Bedrock", "Haiku 5.5 · eu-west-1")
    d.node(xs["pg"] - 88, 40, 176, 56, "store", "Postgres", "session_messages")

    d.legend(732, W, [("muted", "Call"), ("muted+dash", "Return"), ("muted+open", "SSE event"),
                      ("link", "Model call"), ("accent", "Turn ends")])
    return W, H, "\n        ".join(d.parts)


for skin_name, s in SKINS.items():
    suffix = "" if skin_name == "light" else "-dark"
    W, H, body = architecture(s)
    slug = f"vitruvian-architecture{suffix}"
    (OUT / f"{slug}.html").write_text(page(
        s, slug, "Architecture · overview", "How Vitruvian works",
        "Vitruvian architecture",
        "A React app talks through Caddy to a Hono API on one EC2 host; the API hands each student turn to the agent loop, which loads a mode module, calls Claude Haiku 5.5 on Bedrock and stores the transcript in Postgres, while ingestion and side pipelines handle PDFs and Socratic checks.",
        W, H, body,
        "One Node process on EC2 serves the app and the API. Every turn runs through one agent loop, steered by a per-session mode; code holds the state and the guards, the model writes the words.", vb_y=80))
    W, H, body = sequence(s)
    slug = f"vitruvian-turn{suffix}"
    (OUT / f"{slug}.html").write_text(page(
        s, slug, "Sequence · detail", "One student turn",
        "One student turn",
        "A student turn: the browser posts the turn, the server locks the session and writes the input, then loops up to six times calling Bedrock and the mode's tools while streaming text and cards over SSE, persists each step to Postgres, and ends with turn_end.",
        W, H, body,
        "POST /api/sessions/:id/turn answers with a Server-Sent Events stream. A question tool ends the turn; the student's answer arrives with the next turn as that tool's result."))
print("ok")
