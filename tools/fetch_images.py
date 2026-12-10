#!/usr/bin/env python3
"""Download every image on each Discogs listing in the Queen collection.

Run on your own computer:   python3 fetch_images.py
Makes a folder called queen-images next to this file:
  queen-images/<release_id>/<n>.jpg   every image on the listing except the main cover (which covers/ already has)
  queen-images/releases.json          for each release: its images in Discogs order, with size and type
Zip the queen-images folder and attach it to the chat; Claude picks the front, back and label from it.

Faster with a token (60 listings a minute instead of 25):
  DISCOGS_TOKEN=yourtoken python3 fetch_images.py
Running it again skips anything already downloaded.
"""
import io, json, os, ssl, sys, time, urllib.error, urllib.request

USER = "wearily"
FOLDER = "Queen"
MAX_IMAGES = 10          # per listing
SIZE = 360               # longest side in pixels
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "queen-images")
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

os.makedirs(OUT, exist_ok=True)
meta_path = os.path.join(OUT, "releases.json")
meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}

api = f"https://api.discogs.com/users/{USER}/collection/folders"
folder = 0
raw = get(api)
for fo in (json.loads(raw).get("folders", []) if raw else []):
    if fo.get("name", "").lower() == FOLDER.lower():
        folder = fo["id"]

print("Reading the collection from Discogs…")
ids, page = [], 1
while True:
    raw = get(f"{api}/{folder}/releases?per_page=100&page={page}")
    if not raw:
        break
    d = json.loads(raw)
    for rel in d.get("releases", []):
        rid = rel.get("basic_information", {}).get("id")
        if rid and rid not in ids:
            ids.append(rid)
    pages = d.get("pagination", {}).get("pages", 1)
    if page >= pages:
        break
    page += 1; time.sleep(1.5)
if not ids:
    sys.exit("Couldn't read the collection. Check your internet connection.")

wait = 1.1 if TOKEN else 2.5
print(f"{len(ids)} releases. Reading each listing (about {int(len(ids) * wait / 60) + 1} minutes)…")
for n, rid in enumerate(ids, 1):
    key = str(rid)
    if key in meta and meta[key].get("done"):
        continue
    raw = get(f"https://api.discogs.com/releases/{rid}"); time.sleep(wait)
    if not raw:
        print(f"  {n}/{len(ids)}  couldn't read listing {rid}"); continue
    rel = json.loads(raw)
    imgs = rel.get("images") or []
    entry = {"title": rel.get("title"), "artist": ", ".join(a.get("name", "") for a in rel.get("artists", [])),
             "formats": [f.get("name") for f in rel.get("formats", [])], "images": []}
    os.makedirs(os.path.join(OUT, key), exist_ok=True)
    for i, im in enumerate(imgs[:MAX_IMAGES]):
        info = {"n": i, "type": im.get("type"), "w": im.get("width"), "h": im.get("height")}
        if i == 0:
            info["file"] = None          # the main cover: covers/<id>.jpg already has it
        else:
            path = os.path.join(OUT, key, f"{i}.jpg")
            if not os.path.exists(path):
                data = get(im.get("uri") or im.get("resource_url") or "")
                if data:
                    try:
                        pic = Image.open(io.BytesIO(data)).convert("RGB")
                        pic.thumbnail((SIZE, SIZE), Image.LANCZOS)
                        pic.save(path, "JPEG", quality=74, optimize=True, progressive=True)
                    except Exception:
                        pass
                time.sleep(0.2)
            info["file"] = f"{i}.jpg" if os.path.exists(path) else None
        entry["images"].append(info)
    entry["done"] = True
    meta[key] = entry
    json.dump(meta, open(meta_path, "w"), ensure_ascii=False, indent=0)
    print(f"  {n}/{len(ids)}  {entry['title']}  ({len(imgs)} images)")

files = sum(len([f for f in os.listdir(os.path.join(OUT, d)) if f.endswith(".jpg")]) for d in os.listdir(OUT) if os.path.isdir(os.path.join(OUT, d)))
print(f"\nDone: {files} images from {len(meta)} listings in {OUT}\nNow zip the queen-images folder and attach it to the chat.")
