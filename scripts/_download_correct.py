"""One-off: resolve pin.it videos into public/videos/correct/*.mp4."""
import json
import re
import subprocess
import urllib.request
from pathlib import Path

UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

PINS = [
    ("1", "1071997517531335541"),
    ("2", "933371091524235938"),
    ("3", "77053843621398920"),
    ("4", "1084100941600243792"),
    ("5", "179229260166682090"),
]


def fetch(url: str) -> bytes:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": UA,
            "Accept": "text/html,application/json",
            "Accept-Language": "en-US,en;q=0.9",
        },
    )
    with urllib.request.urlopen(req, timeout=45) as r:
        return r.read()


def pin_json(pin_id: str) -> dict | None:
    url = f"https://www.pinterest.com/pin/{pin_id}/"
    html = fetch(url).decode("utf-8", "replace")
    m = re.search(
        r'<script id="__PWS_INITIAL_PROPS__" type="application/json">(.*?)</script>',
        html,
    )
    if not m:
        print(pin_id, "no props")
        return None
    data = json.loads(m.group(1))
    pins = data.get("initialReduxState", {}).get("pins", {})
    pin = pins.get(pin_id)
    if pin:
        return pin
    # sometimes the canonical id differs
    if len(pins) == 1:
        return next(iter(pins.values()))
    print(pin_id, "pins in page", list(pins)[:5], "html", len(html))
    title = re.search(r"<title>(.*?)</title>", html)
    print(" title", title.group(1)[:160] if title else None)
    return None


def collect_media(obj, out: list):
    if isinstance(obj, dict):
        url = obj.get("url")
        if isinstance(url, str) and ("pinimg.com" in url) and (url.endswith(".mp4") or ".m3u8" in url or "/videos/" in url):
            out.append(url)
        for v in obj.values():
            collect_media(v, out)
    elif isinstance(obj, list):
        for v in obj:
            collect_media(v, out)


def best_url(urls: list[str]) -> str | None:
    mp4s = [u for u in urls if ".mp4" in u]
    if mp4s:
        # prefer 720
        mp4s.sort(key=lambda u: ("720" not in u, len(u)))
        return mp4s[0]
    hls = [u for u in urls if ".m3u8" in u]
    return hls[0] if hls else None


def download(n: str, media_url: str, dest: Path):
    dest.parent.mkdir(parents=True, exist_ok=True)
    if ".m3u8" in media_url:
        print(" ffmpeg", n, media_url)
        subprocess.check_call(
            [
                r"C:\ffmpeg\bin\ffmpeg.exe",
                "-y",
                "-i",
                media_url,
                "-c",
                "copy",
                "-bsf:a",
                "aac_adtstoasc",
                str(dest),
            ]
        )
    else:
        print(" curl", n, media_url)
        data = fetch(media_url)
        dest.write_bytes(data)
    print(" saved", dest, dest.stat().st_size)


def main():
    out_dir = Path("public/videos/correct")
    for n, pin_id in PINS:
        print("====", n, pin_id)
        pin = pin_json(pin_id)
        if not pin:
            continue
        urls: list[str] = []
        collect_media(pin.get("videos"), urls)
        collect_media(pin.get("story_pin_data"), urls)
        uniq = list(dict.fromkeys(urls))
        print(" media", len(uniq))
        for u in uniq:
            print(" ", u)
        chosen = best_url(uniq)
        if not chosen:
            print(" NO MEDIA")
            continue
        download(n, chosen, out_dir / f"{n}.mp4")


if __name__ == "__main__":
    main()
