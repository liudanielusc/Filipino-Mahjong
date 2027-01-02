// Mahjong night at home: builds the game with shared tables switched on and serves it, with the table server, to every
// phone on the same Wi-Fi. Nothing leaves the house and nothing is installed on the phones.
//
//   npm run table-night            then open the printed address on each phone
import { build } from 'vite';
import { createRelay, lanAddresses } from '../relay/local.mjs';

process.env.VITE_RELAY_URL = 'same-origin'; // read by vite.config.ts and built into the app
await build({ logLevel: 'warn', build: { outDir: 'dist-table', emptyOutDir: true } });
const port = Number(process.env.PORT ?? 4175);
createRelay({ app: 'dist-table' }).listen(port, () => {
  console.log('\nOn each phone, on the same Wi-Fi, open:\n');
  for (const a of lanAddresses(port)) console.log(`  ${a}`);
  console.log('\nOne person opens a table and the others join with its code. Press Ctrl+C here to stop.\n');
});
