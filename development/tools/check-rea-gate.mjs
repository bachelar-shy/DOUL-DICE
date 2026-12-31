// Structural gate only. Review actual evidence independently.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const text = x => typeof x === 'string' && x.trim().length > 0;
const texts = x => Array.isArray(x) && x.length > 0 && x.every(text);
export function evaluate(r, phase, repoRoot = root) {
  const errors = [];
  const req = (ok,msg) => { if (!ok) errors.push(msg); };
  const exists = p => {
    if (!text(p) || path.isAbsolute(p)) return false;
    const full = path.resolve(repoRoot,p);
    return full.startsWith(path.resolve(repoRoot)+path.sep) && fs.existsSync(full) && fs.statSync(full).isFile();
  };
  if (!r || typeof r !== 'object' || Array.isArray(r)) return ['invalid record'];
  const ref = r.reference ?? {}, d = r.decision ?? {}, review = d.review ?? {};
  req(['preflight','architecture','release'].includes(phase),'unknown gate');
  req(r.schema === 1,'schema 1 required');
  for (const k of ['task','scope','baseline','owner']) req(text(r[k]),'missing '+k);
  req(exists(ref.summary),'reference summary missing from worktree');
  req(text(ref.source),'missing original evidence locator');
  req(texts(ref.findings),'missing findings');
  req(texts(ref.limitations),'missing limitations');
  req(exists(d.adr),'ADR missing from worktree');
  req(exists(r.plan),'work plan missing from worktree');
  req(texts(d.alternatives) && new Set(d.alternatives).size >= 2,'compare at least two alternatives');
  req(text(d.candidate),'missing candidate');
  req(['proposed','accepted','rejected'].includes(d.status),'invalid ADR status');
  req(['pending','approved','rejected'].includes(review.status),'invalid review status');
  req(Array.isArray(r.blockers) && r.blockers.every(text),'record blockers');
  const checks = Array.isArray(r.checks) ? r.checks : [];
  req(new Set(checks.map(c=>c?.id)).size === checks.length,'duplicate check ID');
  for (const p of ['architecture','release']) req(checks.some(c=>c?.phase===p),'missing '+p+' checks');
  for (const c of checks) {
    if (!c || typeof c !== 'object') {errors.push('invalid check');continue;}
    req(text(c.id) && text(c.description),'missing check id/description');
    req(['architecture','release'].includes(c.phase),'invalid check phase '+c.id);
    req(['pending','blocked','passed','not_applicable'].includes(c.status),'invalid check status '+c.id);
    if (['passed','not_applicable'].includes(c.status)) req(text(c.evidence),'missing evidence/rationale '+c.id);
    req(typeof c.mandatory==='boolean','missing mandatory flag '+c.id);
    if (c.mandatory) req(c.status!=='not_applicable','mandatory check cannot be waived: '+c.id);
  }
  if (phase==='architecture' || phase==='release') {
    req(d.status==='accepted','ADR not accepted');
    req(review.status==='approved' && text(review.reviewer) && review.reviewer!==r.owner && text(review.evidence),'independent architecture review not approved');
    for (const c of checks.filter(c=>c?.phase==='architecture'||(phase==='release'&&c?.phase==='release'))) {
      req(['passed','not_applicable'].includes(c.status),'open check: '+c.id);
    }
  }
  if (phase==='release') req(Array.isArray(r.blockers)&&r.blockers.length===0,'release blockers remain');
  return errors;
}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const [recordPath,phase='preflight']=process.argv.slice(2);
    if (!recordPath) throw new Error('usage: check-rea-gate.mjs RECORD preflight|architecture|release');
    const r=JSON.parse(fs.readFileSync(path.resolve(recordPath),'utf8'));
    const e=evaluate(r,phase);
    console.log((e.length?'BLOCKED':'PASS')+' '+phase+' '+r.task);
    for (const s of e) console.log('- '+s);
    if (e.length) process.exitCode=1;
  } catch(e) { console.error(e.message); process.exitCode=2; }
}
