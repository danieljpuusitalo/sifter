"""Render promo.html to frames or MP4.

Usage:
  python3 render.py stills OUT_DIR t1 t2 ...   # PNG stills at given seconds
  python3 render.py video OUT.mp4 [fps]        # full video via ffmpeg
"""
import subprocess
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HTML = (Path(__file__).parent / "promo.html").resolve().as_uri()


def open_page(p):
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
    page.goto(HTML)
    page.evaluate("document.fonts.ready")
    page.evaluate("init()")
    return browser, page


def stills(out_dir, times):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser, page = open_page(p)
        for t in times:
            page.evaluate(f"render({t})")
            page.screenshot(path=str(out / f"t{float(t):05.2f}.png"))
        browser.close()


def video(out_path, fps=60):
    with sync_playwright() as p:
        browser, page = open_page(p)
        total = page.evaluate("TOTAL")
        frames = int(round(total * fps))
        ff = subprocess.Popen(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(fps), "-i", "-",
             "-c:v", "libx264", "-preset", "slow", "-crf", "15", "-pix_fmt", "yuv420p",
             "-movflags", "+faststart", out_path],
            stdin=subprocess.PIPE,
        )
        for i in range(frames):
            page.evaluate(f"render({i / fps})")
            ff.stdin.write(page.screenshot(type="png"))
            if i % 120 == 0:
                print(f"frame {i}/{frames}", flush=True)
        ff.stdin.close()
        ff.wait()
        browser.close()
        print("done", out_path)


if __name__ == "__main__":
    mode = sys.argv[1]
    if mode == "stills":
        stills(sys.argv[2], sys.argv[3:])
    else:
        video(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 60)
