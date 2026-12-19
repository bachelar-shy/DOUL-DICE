import {createHash, generateKeyPairSync} from 'node:crypto';
import {signRelease, releaseBytes} from '../../services/desktop-release.mjs';

export function fixture() {
  const keys = generateKeyPairSync('ed25519');
  const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
  const packageBytes = Buffer.from('fixture installer');
  const artifacts = [
    {platform: 'windows-x64', filename: 'DICE-v0.9.11-win-x64-Setup.exe', size: packageBytes.length, sha256: sha256(packageBytes)},
    {platform: 'macos-arm64', filename: 'DICE-v0.9.11-connected-macos-arm64.zip', size: 1, sha256: sha256('x')}
  ];
  const manifest = signRelease({format: 1, version: '0.9.11', sequence: 10, expires_at: 2000, artifacts}, keys.privateKey);
  return {keys, manifest, artifacts, packageBytes};
}

if (process.argv.includes('--native')) {
  const {keys, manifest, artifacts} = fixture();
  const rotatedKeys = generateKeyPairSync('ed25519');
  const rotatedManifest = signRelease({format: 1, version: '0.9.12', sequence: 11, expires_at: 2000, artifacts: [
    {platform: 'windows-x64', filename: 'DICE-v0.9.12-win-x64-Setup.exe', size: artifacts[0].size, sha256: artifacts[0].sha256},
    {platform: 'macos-arm64', filename: 'DICE-v0.9.12-connected-macos-arm64.zip', size: 1, sha256: artifacts[1].sha256}
  ]}, rotatedKeys.privateKey);
  const spki = k => k.publicKey.export({type: 'spki', format: 'der'}).toString('base64');
  const reply = {update_available: false, artifact: {filename: 'ignore-unsigned-wrapper'}, manifest: {...manifest, artifacts}};
  const rotatedReply = {update_available: true, manifest: rotatedManifest};
  console.log(Buffer.from(JSON.stringify(reply)).toString('base64'));
  console.log(releaseBytes(manifest).toString('base64'));
  console.log(spki(keys));
  console.log(spki(rotatedKeys));
  console.log(Buffer.from(JSON.stringify(rotatedReply)).toString('base64'));
}
