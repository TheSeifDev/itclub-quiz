import json
import re
import urllib.request
from pathlib import Path

pins = [
    "1071997517531335541",
    "933371091524235938",
    "1044835182321813494",
    "1084100941600243792",
    "1089167491160004176",
]
ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
out = Path("scripts/_pin_html")
out.mkdir(parents=True, exist_ok=True)

for p in pins:
    url = f"https://www.pinterest.com/pin/{p}/"
    req = urllib.request.Request(
        url,
        headers={"User-Agent": ua, "Accept-Language": "en-US,en;q=0.9"},
    )
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            html = r.read().decode("utf-8", "replace")
            status = r.status
    except Exception as e:
        print("PIN", p, "ERR", type(e).__name__, e)
        continue
    (out / f"{p}.html").write_text(html, encoding="utf-8")
    print("PIN", p, "status", status, "len", len(html))
    found = set(re.findall(r"https:[^\"'\\s<>]+?\.mp4", html))
    found |= set(u.replace("\\/", "/") for u in re.findall(r"https:\\/\\/[^\"'\\s]+?\.mp4", html))
    print(" mp4 count", len(found))
    for u in sorted(found)[:12]:
        print(" ", u[:220])
