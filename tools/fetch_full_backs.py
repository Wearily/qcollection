#!/usr/bin/env python3
"""Add full-size CD back scans to the queen-images folder, for sharp spines on the shelf.

Run it next to the queen-images folder that fetch_images.py made:   python3 fetch_full_backs.py
For each CD whose listing has a wide back scan (a tray card with both spines, about 151 x 118 mm),
it saves that scan again at full size as queen-images/<release_id>/<n>_full.jpg.
Faster with a token:   DISCOGS_TOKEN=yourtoken python3 fetch_full_backs.py
Running it again skips anything already downloaded. Then zip the whole queen-images folder and attach it.
"""
import io, json, os, ssl, sys, time, urllib.error, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "queen-images")
if not os.path.isdir(OUT):
    OUT = os.path.join(os.path.expanduser("~"), "Downloads", "queen-images")
MAX_W = 1200            # widest side to keep
TOKEN = os.environ.get("DISCOGS_TOKEN", "").strip()
HEAD = {"User-Agent": "QueenShelf/1.0"}
if TOKEN:
    HEAD["Authorization"] = "Discogs token=" + TOKEN

try:
    from PIL import Image
except ImportError:
    sys.exit("Pillow is missing. Run:  python3 -m pip install --user pillow   then try again.")
try:
    import certifi
    CTX = ssl.create_default_context(cafile=certifi.where())
except ImportError:
    sys.exit("certifi is missing. Run:  python3 -m pip install --user certifi   then try again.")

meta_path = os.path.join(OUT, "releases.json")
if not os.path.exists(meta_path):
    sys.exit("Can't find queen-images/releases.json. Put this script next to the queen-images folder, or keep that folder in Downloads.")
meta = json.load(open(meta_path))

def get(url, tries=5):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HEAD), timeout=30, context=CTX) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 429:
                print("  Discogs asked us to slow down, waiting 60 s…"); time.sleep(60); continue
            if e.code in (401, 403):
                sys.exit("Discogs refused access. Check the token, or run without one.")
            if e.code == 404:
                return None
            time.sleep(3)
        except Exception as e:
            print("  retrying after error:", e); time.sleep(3)
    return None

# CDs with a wide back scan
todo = []
for rid, rel in meta.items():
    if not any(f in ("CD", "CDr", "SACD", "Hybrid", "SHM-CD", "Blu-spec CD") for f in rel.get("formats") or []):
        continue
    wide = [im["n"] for im in rel.get("images", []) if im["n"] > 0 and im.get("w") and im.get("h") and 1.23 < im["w"] / im["h"] < 1.4]
    wide = [n for n in wide if not os.path.exists(os.path.join(OUT, rid, f"{n}_full.jpg"))]
    if wide:
        todo.append((rid, wide))

if not todo:
    sys.exit("Nothing to add: every CD back scan with spines is already saved at full size.")
wait = 1.1 if TOKEN else 2.5
print(f"{len(todo)} CDs have back scans with spines. Downloading them at full size (about {int(len(todo) * wait / 60) + 1} minutes)…")
saved = 0
for k, (rid, ns) in enumerate(todo, 1):
    raw = get(f"https://api.discogs.com/releases/{rid}"); time.sleep(wait)
    if not raw:
        print(f"  {k}/{len(todo)}  couldn't read listing {rid}"); continue
    imgs = json.loads(raw).get("images") or []
    for n in ns:
        if n >= len(imgs):
            continue
        data = get(imgs[n].get("uri") or imgs[n].get("resource_url") or "")
        if not data:
            continue
        pic = Image.open(io.BytesIO(data)).convert("RGB")
        if pic.width > MAX_W:
            pic = pic.resize((MAX_W, round(pic.height * MAX_W / pic.width)), Image.LANCZOS)
        pic.save(os.path.join(OUT, rid, f"{n}_full.jpg"), "JPEG", quality=84, progressive=True)
        saved += 1
        time.sleep(0.2)
    print(f"  {k}/{len(todo)}  {meta[rid].get('title')}")

print(f"\nDone: {saved} full-size back scans added to {OUT}\nNow zip the whole queen-images folder and attach it to the chat.")
