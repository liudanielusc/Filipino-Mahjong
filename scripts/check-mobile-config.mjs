// Release gate for the iOS shell: identity, export compliance, privacy manifest, icon, device family, landscape.
// Usage: node scripts/check-mobile-config.mjs
import { readFileSync, existsSync } from 'node:fs';

const APP_ID = 'io.github.liudanielusc.pinoymahjong';
const problems = [];
const read = (p) => readFileSync(p, 'utf8');
const need = (ok, msg) => ok || problems.push(msg);

const cap = read('capacitor.config.ts');
need(cap.includes(`appId: '${APP_ID}'`), `capacitor.config.ts appId must be ${APP_ID}`);
need(/loggingBehavior:\s*'debug'/.test(cap), "capacitor.config.ts loggingBehavior must be 'debug' (no bridge logs in release)");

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

if (problems.length) {
  for (const p of problems) console.log(`::error::${p}`);
  process.exit(1);
}
console.log('iOS configuration OK');
