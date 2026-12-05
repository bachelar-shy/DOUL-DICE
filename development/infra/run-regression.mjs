import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { finished } from 'node:stream/promises';

const suite = process.argv[2];
if (!['browser', 'postgres'].includes(suite)) throw new Error('Choose browser or postgres');
const concurrency = Number(process.env.DICE_TEST_CONCURRENCY ?? 2);
if (!Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > 6) throw new Error('Test concurrency must be between 1 and 6');
const root = new URL('../', import.meta.url);
const cwd = fileURLToPath(root);
const data = join(cwd, '.data');
await mkdir(data, { recursive: true, mode: 0o700 });
const out = await mkdtemp(join(data, suite + '-regression-'));
const names = (await readdir(new URL('tests', root))).filter(name => suite === 'browser'
  ? /^browser-.*\.mjs$/.test(name)
  : /^postgres-.*\.mjs$/.test(name) && !name.startsWith('postgres-local-translation-'));

const env = { ...process.env };
if (suite === 'browser') env.DICE_PLAYWRIGHT_PATH ??= join(cwd, 'node_modules/playwright');
const results = new Map();
let next = 0;

async function run(name) {
  const logPath = join(out, name.replace(/\.mjs$/, '.log'));
  const args = [join(cwd, 'tests', name)];
  if (suite === 'postgres') args.push(join(out, name.replace(/\.mjs$/, '.json')));
  const log = createWriteStream(logPath, { mode: 0o600 });
  const child = spawn(process.execPath, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', data => log.write(data));
  child.stderr.on('data', data => log.write(data));
  const code = await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => resolve(code));
  });
  log.end();
  await finished(log);
  results.set(name, code);
  console.log((code === 0 ? 'PASS ' : 'FAIL ') + name);
  if (code !== 0) console.log((await readFile(logPath, 'utf8')).slice(-4200));
}
await Promise.all(Array.from({ length: Math.min(concurrency, names.length) }, async () => {
  while (next < names.length) await run(names[next++]);
}));
const report = { suite, passed: [...results.values()].filter(code => code === 0).length, total: names.length, results: Object.fromEntries(results) };
await writeFile(join(out, 'status.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
console.log(JSON.stringify({ ...report, evidence: out }));
if (!names.length || report.passed !== names.length) process.exitCode = 1;
