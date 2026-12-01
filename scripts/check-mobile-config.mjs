// Release gate for the iOS shell: identity, export compliance, privacy manifest, icon, device family, landscape.
// Usage: node scripts/check-mobile-config.mjs
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';

const APP_ID = 'io.github.liudanielusc.pinoymahjong';
const problems = [];
const read = (p) => readFileSync(p, 'utf8');
const need = (ok, msg) => ok || problems.push(msg);

const cap = read('capacitor.config.ts');
need(cap.includes(`appId: '${APP_ID}'`), `capacitor.config.ts appId must be ${APP_ID}`);
need(/loggingBehavior:\s*'debug'/.test(cap), "capacitor.config.ts loggingBehavior must be 'debug' (no bridge logs in release)");
need(/backgroundColor:\s*'#093426'/.test(cap), 'capacitor.config.ts ios.backgroundColor must be the felt colour (no white flash at launch)');

const plist = read('ios/App/App/Info.plist');
need(/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/.test(plist), 'Info.plist: ITSAppUsesNonExemptEncryption must be false');
need(/<key>PMGitCommit<\/key>\s*<string>\$\(PM_GIT_COMMIT\)<\/string>/.test(plist), 'Info.plist: PMGitCommit stamp missing');
need(/<key>CAPACITOR_DEBUG<\/key>\s*<string>\$\(CAPACITOR_DEBUG\)<\/string>/.test(plist), 'Info.plist: CAPACITOR_DEBUG must come from the build setting');
const orientations = plist.match(/<key>UISupportedInterfaceOrientations<\/key>\s*<array>([\s\S]*?)<\/array>/)?.[1] ?? '';
need(!/Portrait/.test(orientations) && /LandscapeLeft/.test(orientations) && /LandscapeRight/.test(orientations), 'Info.plist: the table is landscape-only (LandscapeLeft and LandscapeRight, no portrait)');
need(/<key>UIRequiresFullScreen<\/key>\s*<true\/>/.test(plist), 'Info.plist: UIRequiresFullScreen must be true for a landscape-only app');

const pbx = read('ios/App/App.xcodeproj/project.pbxproj');
need(/PrivacyInfo\.xcprivacy in Resources \*\/,/.test(pbx), 'PrivacyInfo.xcprivacy is not in the App target resources');
need(!/TARGETED_DEVICE_FAMILY = "1,2"/.test(pbx), 'TARGETED_DEVICE_FAMILY must be 1 (iPhone only) in every configuration');
need(pbx.includes(`PRODUCT_BUNDLE_IDENTIFIER = ${APP_ID};`), `project bundle ID must be ${APP_ID}`);
// Release must define CAPACITOR_DEBUG = false explicitly: an undefined setting expands to "" in Info.plist and the
// release workflow's archive check requires the literal "false".
need(/CAPACITOR_DEBUG = false;/.test(pbx), 'Release build settings must set CAPACITOR_DEBUG = false');
need(/IPHONEOS_DEPLOYMENT_TARGET = 15\.0;/.test(pbx), 'deployment target must match Capacitor 8 (iOS 15.0)');
need(existsSync('ios/App/App/PrivacyInfo.xcprivacy'), 'ios/App/App/PrivacyInfo.xcprivacy missing');
need(read('ios/App/App/PrivacyInfo.xcprivacy').includes('NSPrivacyAccessedAPICategoryUserDefaults'), 'privacy manifest must declare UserDefaults (Preferences plugin)');
need(existsSync('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png'), 'app icon missing');

// Launch images: never Capacitor's default placeholder logo (scripts/make-splash.py draws the real one).
const CAPACITOR_DEFAULT_SPLASH = '1b5002b74a5500e697298ced06ca2811ac33f2771f236f3c720ff23243890530';
for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
  const p = `ios/App/App/Assets.xcassets/Splash.imageset/${f}`;
  need(existsSync(p) && createHash('sha256').update(readFileSync(p)).digest('hex') !== CAPACITOR_DEFAULT_SPLASH, `${p} is missing or still the Capacitor placeholder`);
}

// The marketing version in Xcode matches package.json (the release workflow overrides it from the tag).
const version = JSON.parse(read('package.json')).version;
const marketing = [...pbx.matchAll(/MARKETING_VERSION = ([^;]+);/g)].map((m) => m[1]);
need(marketing.length > 0 && marketing.every((v) => v === version), `MARKETING_VERSION (${marketing.join(', ')}) must equal package.json version ${version}`);

if (problems.length) {
  for (const p of problems) console.log(`::error::${p}`);
  process.exit(1);
}
console.log('iOS configuration OK');
