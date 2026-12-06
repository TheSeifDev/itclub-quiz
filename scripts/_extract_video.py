import json
import re
from pathlib import Path

html_dir = Path("scripts/_pin_html")
for path in sorted(html_dir.glob("*.html")):
    text = path.read_text(encoding="utf-8", errors="replace")
    m = re.search(
        r'<script id="__PWS_INITIAL_PROPS__" type="application/json">(.*?)</script>',
        text,
    )
    print("====", path.name, "json", bool(m))
    blob = m.group(1) if m else text
    # unescape common json escapes
    candidates = set(re.findall(r"https:\\?/\\?/[^\"'\\s]+", blob))
    interesting = []
    for c in candidates:
        u = c.replace("\\/", "/")
        if any(k in u for k in ("video", ".mp4", "m3u8", "pinimg.com/videos")):
            interesting.append(u)
    print(" interesting", len(interesting))
    for u in sorted(interesting)[:30]:
        print(" ", u[:240])
    # also search raw for v1.pinimg videos paths without scheme
    paths = set(re.findall(r"videos/[^\"'\\s]{10,180}", blob))
    print(" path hits", len(paths))
    for u in sorted(paths)[:20]:
        print("  PATH", u[:200])
