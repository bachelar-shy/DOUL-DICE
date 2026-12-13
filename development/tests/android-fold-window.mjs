import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const preview = new URL('../apps/mobile/android-preview/', import.meta.url);
const manifest = readFileSync(new URL('AndroidManifest.xml',preview),'utf8');
const activity = manifest.match(/<activity\s[^>]*android:name="\.MainActivity"[^>]*>/)?.[0];
assert.ok(activity, 'MainActivity not declared');
const changes = new Set(activity.match(/android:configChanges="([^"]+)"/)?.[1].split('|'));
for (const dimension of ['orientation','screenSize','keyboardHidden','screenLayout','smallestScreenSize']) {
  assert.ok(changes.has(dimension), 'Activity recreation risk for '+dimension);
}
console.log('PASS MainActivity covers the complete window size transition');
if (process.argv[2]) {
  const aapt = join(process.env.ANDROID_HOME,'build-tools/35.0.0/aapt2');
  const tree = execFileSync(aapt,['dump','xmltree',process.argv[2],'--file','AndroidManifest.xml'],{encoding:'utf8'});
  const mask = Number(tree.match(/android:configChanges\([^)]*\)=(0x[0-9a-f]+)/i)?.[1]);
  const required = 0x80 | 0x100 | 0x400 | 0x800; // orientation, layout, size, smallest size
  assert.equal(mask & required,required);
  console.log('PASS packaged Android configChanges 0x'+mask.toString(16));
}
