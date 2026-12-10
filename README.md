# Queen collection

Everything reads live from Discogs each time a page opens. No CSV exports, no refresh to run.

- **`index.html` — the shelf.** A 3D shelf of the collection, with a Wantlist tab.
- **`wantlist.html` — the wantlist sheet.** A live version of the Aggregate tab from the old Google Sheet: same columns, header colours, price shading and sort order.
- **`supplementary.csv` — the values Discogs doesn't have.** Country, Discogs VG+ price, my price estimate, series and album era, one row per release. It was carried over from the sheet's Supplementary tab.
- **`discogs.js` — shared Discogs reading.** The account, collection folder and "Queen verse" artist list live in `CONFIG` at the top.

## Updating the wantlist values
1. Add or remove wants on Discogs as usual. The sheet picks them up the next time it opens.
2. New wants show **Add Values!** in the pink columns. Tick **Needs values** to see only those.
3. The page looks up the country for each new want by itself. With a token, it also fills in the Discogs VG+ suggested price.
4. Click a pink cell to type your estimate, series or album era.
5. Click **Copy CSV**, then **Open on GitHub**. Select everything in `supplementary.csv`, paste over it and commit.

Releases still in `supplementary.csv` but no longer on the wantlist appear under **Bought or removed**. Ones now in the collection are marked as bought.

## Discogs token (optional)
Paste it into the page's **Discogs token** box. It's kept only in that browser, never in this repo.
With a token, the pages can read the Queen folder and your notes, and look up suggested prices. Make one at https://www.discogs.com/settings/developers.

## Publishing
`.github/workflows/pages.yml` publishes the site on every push to `main`
(Settings → Pages → Source: **GitHub Actions**). It's at https://wearily.github.io/qcollection/.

## Which image is which (`images.json`)
The shelf reads every image on a listing from Discogs. Normally image 1 is the front and image 2 is the back. Where that's wrong, add the release to `images.json`, counting positions from 0 in the listing's order:

```json
{
  "1104540": { "front": 0, "back": 1, "label": 2 },
  "6017769": { "back": null, "note": "No usable back image" }
}
```

- `front`, `back`: the picture used on that face of the shelf piece. `null` means none fits: the front gets a drawn sleeve and the back stays plain.
- `label`: the record label, shown through the hole of a company sleeve.
- `labelB`: the B-side label, seen through the back of a company or plain sleeve (normally image 1).
- `spineImg`, `spineSide`: which image holds the spine and where: `"left"` or `"right"` of the fold (a J-card single's spine is attached left of its cover), or `"whole"` for a spine scanned on its own.
- `open`: a box that opens (the Crown Jewels): `lid` (share of the height), `colour`, and `contents`, each `{t, front, back}` where an image is a number on this listing or `[release, n]`. F opens the lid, ← → take the pieces out one at a time, F turns one over, Esc puts it back.
- `recLabels`, `recFaces`: images for each record side (A, B, C, D): a label scan, or a photo of the whole side (an etched side, a picture disc) used as it is.
- `frontEmpty`: a picture of the front with the record out (a die-cut sleeve), shown while the record is out.
- `exact`: use `size` as measured, without thickening the spine.
- `spine`: `false` stops a CD using the strip cut from its back scan as its spine (when the cut picks up the wrong thing).
- `size`: the real size as it stands on the shelf, `[height, width, thickness]` in cm, e.g. `"size": [29.5, 24, 2.5]`.
- `note`: why, shown under the images in the card.

## Fonts

`fonts/` holds each album's and single's lettering from queenarchive.com, as web fonts. `fonts/fonts.json` maps a title (lower case, punctuation dropped, anything after ` = `, in brackets or after ` / ` ignored) to a font; a single without its own font uses its album's. They letter the spines and the card title for Queen and solo releases. These are commercial fonts: the repo is public, so anyone can download them from it.
