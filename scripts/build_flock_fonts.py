#!/usr/bin/env python3
"""FLOCK RUNNER の部分フォントを作り直す。画面の文を変えたときだけ動かす。

使い方: pip install fonttools brotli のあと、
  python3 scripts/build_flock_fonts.py <node_modules/@fontsource のある場所>
元のフォントは npm の @fontsource/kaisei-decol と @fontsource/zen-kaku-gothic-new (どちらも SIL OFL 1.1)。
"""
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent / "works" / "flock-runner" / "play"
OUT = ROOT / "fonts"


def glyphs() -> str:
    text = "".join((ROOT / name).read_text("utf-8") for name in ("main.mjs", "meta.mjs", "logic.mjs", "scene.mjs", "versions.js"))
    keep = {c for c in text if ord(c) > 0x2000}
    return "".join(sorted(keep | {chr(c) for c in range(0x20, 0x7F)}))


def main() -> None:
    OUT.mkdir(exist_ok=True)
    text = glyphs()
    (OUT / "glyphs.txt").write_text(text, "utf-8")
    source = pathlib.Path(sys.argv[1])
    for family in ("kaisei-decol", "zen-kaku-gothic-new"):
        for part in ("japanese", "latin"):  # 元のフォントは和文と欧文が別ファイル
            subprocess.run([sys.executable, "-m", "fontTools.subset", str(source / family / "files" / f"{family}-{part}-700-normal.woff2"), f"--text-file={OUT / 'glyphs.txt'}", "--flavor=woff2", "--layout-features=kern,palt,liga", f"--output-file={OUT / f'{family}-{part}.woff2'}"], check=True)


if __name__ == "__main__":
    main()
