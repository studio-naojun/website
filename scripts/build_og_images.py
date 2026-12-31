"""Generate cohesive 1200x630 OGP cards matching the NAOJUN STUDIOS ns design system (HUB 093)."""
from __future__ import annotations

from pathlib import Path
import json
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "assets" / "og"
W, H = 1200, 630

PAPER = "#ffffff"
SURFACE = "#eef1ef"
INK = "#101614"
INK_2 = "#56615d"
RULE = "#d5dcd8"
ACCENT = "#006b4f"
DEEP = "#0a3329"
LINE_ON_DEEP = "#58d6a6"

FONT_BOLD_CANDIDATES = [
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc",
]
FONT_REG_CANDIDATES = [
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
]


def load_font(candidates: list[str], size: int) -> ImageFont.FreeTypeFont:
    for path in candidates:
        p = Path(path)
        if p.is_file():
            # Index 0 or 2 for JP in Noto CJK TTC; index 0 renders JP cleanly in NotoSansCJK
            return ImageFont.truetype(str(p), size=size, index=0)
    return ImageFont.load_default()


def draw_mark(draw: ImageDraw.ImageDraw, x: int, y: int, scale: float, color: str) -> None:
    """Draw the NAOJUN STUDIOS wave emblem."""
    pts = [
        (0, 32),
        (10, 32),
        (16, 24),
        (16, 12),
        (24, 6),
        (32, 12),
        (32, 52),
        (40, 58),
        (48, 52),
        (48, 40),
        (56, 32),
        (64, 32),
    ]
    scaled = [(x + px * scale, y + py * scale) for px, py in pts]
    draw.line(scaled, fill=color, width=max(2, int(round(4 * scale))), joint="curve")


def render_card(
    filename: str,
    eyebrow: str,
    title_lines: list[str],
    subtitle: str,
    accent: str = ACCENT,
    specimen_rel: str | None = None,
) -> Path:
    img = Image.new("RGB", (W, H), PAPER)
    draw = ImageDraw.Draw(img)

    # Top accent bar + deep bottom bar
    draw.rectangle([0, 0, W, 12], fill=accent)
    draw.rectangle([0, H - 72, W, H], fill=DEEP)

    f_brand = load_font(FONT_BOLD_CANDIDATES, 26)
    f_eyebrow = load_font(FONT_BOLD_CANDIDATES, 24)
    f_title = load_font(FONT_BOLD_CANDIDATES, 60 if len(title_lines) <= 2 else 52)
    f_sub = load_font(FONT_REG_CANDIDATES, 28)
    f_foot = load_font(FONT_REG_CANDIDATES, 24)

    # Header row
    draw_mark(draw, 72, 56, 0.72, accent)
    draw.text((132, 62), "NAOJUN STUDIOS", fill=INK, font=f_brand)
    draw.line([(72, 124), (W - 72, 124)], fill=RULE, width=2)

    text_max_x = W - 72
    if specimen_rel:
        spec_path = ROOT / specimen_rel
        if spec_path.is_file():
            panel_x, panel_y, panel_w, panel_h = 770, 152, 358, 376
            draw.rounded_rectangle([panel_x - 8, panel_y - 8, panel_x + panel_w + 8, panel_y + panel_h + 8], radius=16, fill=SURFACE, outline=RULE, width=2)
            spec = Image.open(spec_path).convert("RGB")
            ratio = min(panel_w / spec.width, panel_h / spec.height)
            nw, nh = int(spec.width * ratio), int(spec.height * ratio)
            resized = spec.resize((nw, nh), Image.Resampling.LANCZOS)
            ox = panel_x + (panel_w - nw) // 2
            oy = panel_y + (panel_h - nh) // 2
            img.paste(resized, (ox, oy))
            text_max_x = panel_x - 42

    # Eyebrow pill text
    draw.text((72, 160), eyebrow, fill=accent, font=f_eyebrow)

    # Main title
    y = 216
    line_h = 78 if len(title_lines) <= 2 else 68
    for line in title_lines:
        draw.text((72, y), line, fill=INK, font=f_title)
        y += line_h

    # Subtitle
    sub_y = max(y + 18, 412)
    # Simple wrap if specimen narrows area
    if text_max_x < 800 and len(subtitle) > 22:
        mid = len(subtitle) // 2
        draw.text((72, sub_y), subtitle[:mid], fill=INK_2, font=f_sub)
        draw.text((72, sub_y + 38), subtitle[mid:], fill=INK_2, font=f_sub)
    else:
        draw.text((72, sub_y), subtitle, fill=INK_2, font=f_sub)

    # Footer bar
    draw.text((72, H - 52), "日々に、小さな発明を。", fill=PAPER, font=f_foot)
    draw.text((W - 220, H - 52), "naojun.jp", fill=LINE_ON_DEEP, font=f_brand)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / filename
    img.save(out_path, format="PNG", optimize=True)
    return out_path


def stay_hotel_count() -> int:
    dataset = json.loads((ROOT / "stay" / "data" / "hotels.json").read_text(encoding="utf-8"))
    return sum((h.get("status") or "open") in ("open", "planned") for h in dataset["hotels"])


CARDS = [
    ("studio.png", "NAOJUN STUDIOS", ["日々に、小さな発明を。"], "ゲーム・アプリ・無料ツールと、一次資料に基づく調査レポート。", ACCENT, None),
    ("stay.png", "TOOL / FAMILY TRAVEL ATLAS", ["ヒルトン・マリオットの", "子連れホテル検索"], f"日本の{stay_hotel_count()}ホテルを添い寝年齢・朝食・プール・温泉で比較。", "#0f5e56", None),
    ("ametsuta.png", "FREE BROWSER GAME", ["アメツタ"], "押して伸ばし、離して倒す。葉から葉へ登るワンタッチゲーム。", "#1c6b4a", "works/ametsuta/assets/ametsuta-play-2026-12d.webp"),
    ("flock-runner.png", "FREE BROWSER GAME", ["FLOCK RUNNER", "ことりの渡り"], "すれすれでよけて、五つの空と五体の主を越える。", "#2f4a7a", "works/flock-runner/assets/flock-runner-play-2026-12b.webp"),
    ("tools.png", "FREE BROWSER TOOLS", ["調べる、比べる、", "まとめる無料ツール"], "商品横断検索・究極の3行・AIしりとり。登録不要ですぐ使えます。", "#1d4e89", None),
    ("admissions.png", "K.A.N.A.D.E. RESEARCH", ["中学受験レポート"], "学校の発表、その先へ。入試と教育の変化を一次資料から読み解く。", "#2d5a4c", None),
    ("investment.png", "NAOJUN INVESTMENT OBSERVATORY", ["投資レポート"], "市場を観測し、前提を記し、見方を更新する継続的な投資リサーチ。", "#1f4a6e", None),
    ("ai-dev.png", "DAILY SECURITY & DEV WATCH", ["AI開発・セキュリティ日報"], "個人AI開発者向けのセキュリティ情報・障害・開発環境変更を記録。", "#7a3e1d", None),
    ("futurecast.png", "FUTURECAST LEDGER", ["FUTURECAST", "未来予想台帳"], "未来を考え、根拠・判定条件・反証とともに記録する予測台帳。", "#2f3d56", None),
]


def main() -> int:
    for spec in CARDS:
        p = render_card(*spec)
        print(p.relative_to(ROOT).as_posix())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
