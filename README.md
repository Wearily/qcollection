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

## Turning on the site
Settings → Pages → Build and deployment → Source: **Deploy from a branch** → Branch: **main**, folder **/ (root)** → Save.
The site will be at https://wearily.github.io/qcollection/ about a minute later.
