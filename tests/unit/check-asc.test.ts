// The release pre-flight, with a throwaway key and fake App Store Connect answers.
import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript module without types
import { BUNDLE_ID, checkAccount, makeToken, shapeProblems } from '../../scripts/check-asc.mjs';

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const env = {
  ASC_KEY_ID: 'ABCDE12345', ASC_ISSUER_ID: '12345678-1234-1234-1234-123456789012', APPLE_TEAM_ID: 'TEAM123456',
  ASC_KEY_P8: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string, VERSION: '1.0.0', BUILD: '1',
};
const answer = (apps: unknown[], builds: unknown[] = [], status = 200) => async (url: string) =>
  new Response(JSON.stringify({ data: url.includes('/builds') ? builds : apps }), { status });
const app = { id: '1', attributes: { name: 'Todas! Filipino Mahjong', bundleId: BUNDLE_ID } };

describe('App Store Connect pre-flight', () => {
  it('names missing secrets and explains malformed ones without printing them', () => {
    expect(shapeProblems({})[0]).toMatch(/ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8, APPLE_TEAM_ID/);
    expect(shapeProblems(env)).toEqual([]);
    const bad = shapeProblems({ ...env, ASC_KEY_ID: 'short', ASC_KEY_P8: 'not-a-key', APPLE_TEAM_ID: 'TEAM123456\n' });
    expect(bad).toHaveLength(3);
    expect(bad.join()).not.toMatch(/short|not-a-key|TEAM123456/);
  });

  it('signs a token Apple can verify', () => {
    const [h, b, s] = (makeToken(env, 1000) as string).split('.') as [string, string, string];
    expect(JSON.parse(Buffer.from(b, 'base64url').toString())).toEqual({ iss: env.ASC_ISSUER_ID, iat: 1000, exp: 1600, aud: 'appstoreconnect-v1' });
    expect(verify('sha256', Buffer.from(`${h}.${b}`), { key: createPublicKey(privateKey), dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'))).toBe(true);
  });

  it('stops for a rejected key, a missing app record or a used build number', async () => {
    expect((await checkAccount(env, answer([], [], 401))).problems[0]).toMatch(/rejected the key/);
    expect((await checkAccount(env, answer([], [], 403))).problems[0]).toMatch(/Admin role/);
    expect((await checkAccount(env, answer([{ ...app, attributes: { ...app.attributes, bundleId: `${BUNDLE_ID}2` } }]))).problems[0]).toMatch(/No app record/);
    expect((await checkAccount(env, answer([app], [{ id: 'b' }]))).problems[0]).toMatch(/already uploaded/);
    expect(await checkAccount(env, answer([app]))).toEqual({ problems: [], name: 'Todas! Filipino Mahjong' });
  });
});
