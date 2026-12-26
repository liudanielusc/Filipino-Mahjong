// Fails a release in seconds, before the long build, when the App Store Connect setup is not ready: malformed secrets,
// a rejected key, no app record for the bundle ID, or a build number that is already used. Read-only; Node built-ins only,
// so it runs before `npm ci` and no dependency ever sees the key.
// Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8, APPLE_TEAM_ID, and optionally VERSION, BUILD.
import { createPrivateKey, sign } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const BUNDLE_ID = 'io.github.liudanielusc.pinoymahjong';
const API = 'https://api.appstoreconnect.apple.com/v1';

/** Problems with the secrets' shape. Never includes a secret's value. */
export function shapeProblems(env) {
  const p = [];
  const missing = ['ASC_KEY_ID', 'ASC_ISSUER_ID', 'ASC_KEY_P8', 'APPLE_TEAM_ID'].filter((k) => !env[k]?.trim());
  if (missing.length) return [`Missing secrets in the app-store environment: ${missing.join(', ')}. See docs/LAUNCH_KIT.md, step 2.`];
  for (const k of ['ASC_KEY_ID', 'ASC_ISSUER_ID', 'APPLE_TEAM_ID']) if (env[k] !== env[k].trim()) p.push(`${k} has a space or line break around it; set it again.`);
  if (!/^[A-Z0-9]{10}$/.test(env.ASC_KEY_ID.trim())) p.push('ASC_KEY_ID should be 10 letters and digits (the Key ID).');
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(env.ASC_ISSUER_ID.trim())) p.push('ASC_ISSUER_ID should be a UUID (the Issuer ID above the keys table).');
  if (!/^[A-Z0-9]{10}$/.test(env.APPLE_TEAM_ID.trim())) p.push('APPLE_TEAM_ID should be 10 letters and digits (Membership details).');
  try {
    if (createPrivateKey(env.ASC_KEY_P8).asymmetricKeyType !== 'ec') p.push('ASC_KEY_P8 is not an App Store Connect (EC) key.');
  } catch {
    p.push('ASC_KEY_P8 is not a readable key. Paste the whole .p8 file, including the BEGIN and END lines.');
  }
  return p;
}

export function makeToken(env, now = Math.floor(Date.now() / 1000)) {
  const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
  const body = `${b64({ alg: 'ES256', kid: env.ASC_KEY_ID, typ: 'JWT' })}.${b64({ iss: env.ASC_ISSUER_ID, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' })}`;
  return `${body}.${sign('sha256', Buffer.from(body), { key: createPrivateKey(env.ASC_KEY_P8), dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

export async function checkAccount(env, fetcher = fetch) {
  const get = (path) => fetcher(`${API}${path}`, { headers: { Authorization: `Bearer ${makeToken(env)}` } });
  const r = await get(`/apps?filter[bundleId]=${BUNDLE_ID}&fields[apps]=name,bundleId`);
  if (r.status === 401) return { problems: ['App Store Connect rejected the key (401). Check that the Key ID, Issuer ID and .p8 belong together and the key is not revoked.'] };
  if (r.status === 403) return { problems: ['App Store Connect refused the key (403). It needs the Admin role, and any pending Apple agreement must be accepted.'] };
  if (!r.ok) return { problems: [`App Store Connect answered ${r.status}. Try again later.`] };
  const app = (await r.json()).data.find((a) => a.attributes.bundleId === BUNDLE_ID); // the filter also matches prefixes
  if (!app) return { problems: [`No app record for ${BUNDLE_ID}. Create it first: docs/LAUNCH_KIT.md, step 1.`] };
  if (!env.VERSION || !env.BUILD) return { problems: [], name: app.attributes.name };
  const b = await get(`/builds?filter[app]=${app.id}&filter[preReleaseVersion.version]=${env.VERSION}&filter[version]=${env.BUILD}&limit=1`);
  const used = b.ok && (await b.json()).data.length > 0;
  return { problems: used ? [`Build ${env.VERSION} (${env.BUILD}) was already uploaded. Use a higher build number.`] : [], name: app.attributes.name };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  let problems = shapeProblems(process.env);
  let name;
  if (!problems.length) ({ problems, name } = await checkAccount(process.env));
  for (const p of problems) console.log(`::error::${p}`);
  if (problems.length) process.exit(1);
  console.log(`App Store Connect ready: app record "${name}" found, key accepted.`);
}
