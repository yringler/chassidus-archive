/**
 * `/.well-known/`: the files by which this site says that the archive's phone app may open its recording pages (`/r/<id>`).
 * Google reads `assetlinks.json`, Apple the other, when the app is installed or updated. With the app, a tapped link to a
 * recording opens there; without it, here. Nothing else on the site opens the app.
 *
 * The keys are those Google Play signs the app with, the same as in `PHONE_APPS` of the torahlearningtools repository
 * (`apps/accounts/src/apps.ts`), which says where they come from: change the two together. The app's side is in the lessons2
 * repository, `apps/chassidus_archive/lib/src/archive_links.dart`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ANDROID = {
  package_name: 'com.torahlearningtools.archive',
  sha256_cert_fingerprints: [
    'E8:29:9C:A2:D5:50:B3:5C:98:D7:47:CF:56:71:AD:9C:31:B8:9E:3E:1B:FF:29:7D:1B:C3:E1:53:87:6F:00:60',
    'F7:5D:B4:0C:C0:57:D9:DA:45:E2:37:A9:DD:61:1D:C0:2A:6A:D4:6C:D8:E6:61:34:CA:23:57:8E:8B:23:90:1D',
    'BE:4C:5E:C8:C6:D3:C7:F0:23:4D:BF:3C:5B:CE:AB:2E:E2:14:D7:CE:32:F0:A9:7A:E0:9A:F7:65:F8:64:9B:80',
  ],
};
const IOS = '25U5MTYA8U.com.torahlearningtools.archive';

/** By file name. */
export const APP_LINKS: Readonly<Record<string, unknown>> = {
  'assetlinks.json': [
    { relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', ...ANDROID } },
  ],
  'apple-app-site-association': { applinks: { details: [{ appIDs: [IOS], components: [{ '/': '/r/*' }] }] } },
};

export function writeAppLinks(out: string): void {
  mkdirSync(join(out, '.well-known'), { recursive: true });
  for (const [name, json] of Object.entries(APP_LINKS)) writeFileSync(join(out, '.well-known', name), `${JSON.stringify(json, null, 2)}\n`);
}
