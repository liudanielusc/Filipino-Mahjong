# The table server

Shared tables need one small server that passes messages between the phones. It knows nothing about mahjong: the phone that
opens a table runs the game, and the server only forwards. It stores nothing except, for up to a day, the key that lets the
same phone reopen its own table.

**A normal build has none of this.** Without `VITE_RELAY_URL` the app shows no "Play together" button and its security policy
blocks every connection, exactly as before.

## At home, tonight

```
npm run table-night
```

It builds the game, serves it from this computer and prints an address. Every phone on the same Wi-Fi opens that address in
its browser. Windows may ask once whether Node may use the private network. No account, nothing leaves the house.

## For people in different places

`cloudflare.mjs` and `wrangler.toml` are ready for Cloudflare Workers. It needs a Cloudflare account; check its current free
limits first. Then, from this folder:

```
npx wrangler deploy
```

Build the app with the address it prints: `VITE_RELAY_URL=wss://todas-table.<account>.workers.dev npm run build`.

**Before any App Store build that has a relay:** the privacy policy, the store description, the support page and the review
notes all say that the app never uses the network. Each needs new wording, and the App Privacy answers in App Store
Connect need another look. The server sees table codes, the names people type, and the moves while it forwards them.

## Files

- `core.mjs`: the rules of the relay. Who may open, join and reopen a table.
- `local.mjs`: the same under Node, no packages. Also used by the tests.
- `cloudflare.mjs`: the same as one Durable Object per table.
