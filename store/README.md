# The App Store page

Everything the store shows for this app, kept next to the code it describes.

| What | Where |
|---|---|
| The page to paste from | [LISTING.md](LISTING.md) (made by the check, never edited by hand) |
| The texts | `metadata/*.txt` |
| What the app can do, which screens do it, and which sentence sells it | `store.json` → `features` |
| The pictures, their order and headlines | `store.json` → `shots`, files in `screenshots/` |
| Icon | the path in `store.json` → `icon`; other drafts in `icon-ideas/` |
| The page as it went out with each build | `builds/<version>-<build>/` |

## A new feature, in the same pull request

1. Add it to `features` in `store.json`: its screens, and `says`, a phrase from the description that sells it. If it should not be sold (off in normal builds, too small), give the reason in `unsold`.
2. Write that sentence into `metadata/description.txt`, add a line to `metadata/whats_new.txt`, and update `promotional_text.txt` if it is now the best reason to download.
3. If it deserves a picture, add a scene to `tests/store/shots.spec.ts` and a headline to `shots`. Ten is Apple's limit, and most people see only the first three, so swap the weakest out rather than adding at the end.
4. Run `node scripts/store/check.mjs --write && node scripts/check-store.mjs --write`. The second one rebuilds `docs/LAUNCH_KIT.md`.

CI runs the same check. It fails when a new screen is not in `store.json`, and when a feature's sentence disappears from the description. It warns when a screen changed after its picture was taken.

## Pictures

The "Store pictures" workflow plays a seeded game in WebKit on a Mac (`tests/store/shots.spec.ts`), so tiles and text look as they do on an iPhone. Then `scripts/store/frame.mjs` adds the headlines, and the finished pictures are committed to the branch. It starts by hand (Actions → Store pictures → Run workflow, on a branch) or by itself when a branch named `store/…` is pushed.

## When a build goes to Apple

The page must match the build (guideline 2.3). Run `node scripts/store/check.mjs --freeze <version>-<build>` on the commit that is tagged, and paste from that copy. Nothing in this folder reaches the App Store by itself: the owner pastes it, or says yes to it first.
