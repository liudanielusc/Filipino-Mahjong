# Working in this repository

## Every new feature updates the App Store page, in the same pull request

`store/` holds the app's store page: texts, pictures and icon. When you add, change or remove something a person can see:

1. Add the feature to `store/store.json`, and write the sentence that sells it in `store/metadata/description.txt` (or say there why it is not sold).
2. Add a line to `store/metadata/whats_new.txt`. Rewrite the subtitle, promotional text or keywords if this is now the best reason to download.
3. If it beats one of the pictures, add a scene to `tests/store/shots.spec.ts` and swap the weakest picture out.
4. Run `node scripts/store/check.mjs --write && node scripts/check-store.mjs --write`. CI fails when a new screen is missing from the page.

Describe only what the code on `main` does. Nothing in `store/` goes to the App Store, and no live privacy page changes, without the owner's yes. Details: [store/README.md](store/README.md).
