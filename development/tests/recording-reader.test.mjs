import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,mkdir,rm,symlink,rename,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {createRecordingReader,recordingRange} from '../services/recording-reader.mjs';
test('bounded authenticated recording file reader rejects tamper and mount/path substitution',async()=>{
 const root=await mkdtemp(join(await realpath(tmpdir()),'dice-reader-qa-')),id=randomUUID(),dir=join(root,id);
 const bytes=Buffer.from('Synthetic archive fixture data for range test');const sha256=createHash('sha256').update(bytes).digest('hex');
 const meta={id,kind:'audio',state:'ready',format:'opus',bytes:bytes.length,sha256};
 try{
  await mkdir(dir,{mode:0o700});await writeFile(join(dir,'manifest.json'),JSON.stringify(meta),{mode:0o600});await writeFile(join(dir,'recording.opus'),bytes,{mode:0o600});
  const reader=await createRecordingReader({nasRoot:root,requireSeparateDevice:false});
  const opened=await reader.open(meta);try{const chunks=[];for await(const b of opened.stream(3,12))chunks.push(b);assert.deepEqual(Buffer.concat(chunks),bytes.subarray(3,13));assert.equal(opened.mime,'audio/ogg')}finally{await opened.close()}
  await assert.rejects(reader.open({...meta,id:'../bad'}),e=>e.status===404);
  await assert.rejects(reader.open({...meta,state:'processing'}),e=>e.status===404);
  await assert.rejects(reader.open({...meta,sha256:'0'.repeat(64)}),e=>e.status===503);
  await rename(join(dir,'recording.opus'),join(dir,'prior'));await symlink(join(dir,'prior'),join(dir,'recording.opus'));
  await assert.rejects(reader.open(meta),e=>e.status===503);
  await rm(join(dir,'recording.opus'));await rename(join(dir,'prior'),join(dir,'recording.opus'));
  await writeFile(join(dir,'recording.opus'),Buffer.alloc(bytes.length,3));await assert.rejects(reader.open(meta),e=>e.status===503);
  await assert.rejects(createRecordingReader({nasRoot:root,mountRoot:root}),/Mounted recording archive required/);
 }finally{await rm(root,{recursive:true,force:true})}
});
test('byte ranges are bounded and reject malformed/multiple ranges',()=>{
 assert.deepEqual(recordingRange(undefined,10),{start:0,end:9,partial:false});
 assert.deepEqual(recordingRange('bytes=2-4',10),{start:2,end:4,partial:true});
 assert.deepEqual(recordingRange('bytes=-4',10),{start:6,end:9,partial:true});
 assert.deepEqual(recordingRange('bytes=3-',10),{start:3,end:9,partial:true});
 for(const x of ['bytes=-0','bytes=10-','bytes=4-2','bytes=0-1,4-5','bytes=','bytes=-','bytes=999999999999999999999-'])assert.equal(recordingRange(x,10),null,x);
});
