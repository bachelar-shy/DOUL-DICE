import { createHash } from 'node:crypto';
import { readPrivateReleaseFile } from '../services/private-release-files.mjs';
import { initializeLeaveCheckpoint, openLeaveCheckpoint } from '../leave/src/checkpoint-store.mjs';

const [action,path,arg,digest,destination,extra] = process.argv.slice(2);
function check(value) { if (!value) throw Error('Expected status, initialize, snapshot, freeze or thaw with exact input'); }
const hex = /^[0-9a-f]{64}$/;
check(path && !extra&&(action==='snapshot'?destination:!destination));
if(action==='initialize'){
  check(arg&&digest&&hex.test(digest));
  const bytes=readPrivateReleaseFile(arg,9*1024*1024);
  check(createHash('sha256').update(bytes).digest('hex')===digest);
  initializeLeaveCheckpoint(path,JSON.parse(bytes));
}
const store=openLeaveCheckpoint(path);
try {
  if(action==='freeze'||action==='thaw'||action==='snapshot'){
    check(arg&&/^(?:0|[1-9][0-9]*)$/.test(arg)&&digest&&hex.test(digest));
    console.log(JSON.stringify(action==='snapshot'?store.snapshot(destination,Number(arg),digest):
      store.setFrozen(action==='freeze',Number(arg),digest)));
  } else {
    check(action==='initialize'||action==='status'&&!arg&&!digest);
    console.log(JSON.stringify(store.status()));
  }
} finally {store.close();}
