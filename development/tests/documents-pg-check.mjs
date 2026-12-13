import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
export async function checkDocuments({repo,pool,runtimePool,request,actor,member,other,tokenA,tokenB,tokenD,project,pass}){
 const original=Buffer.from('Synthetic first drawing document bytes\n'),revised=Buffer.from('Synthetic revised drawing document bytes\n');
 const file=(content,extra={})=>({request_id:randomUUID(),filename:'drawing-review.txt',mime:'text/plain',note:'Synthetic revision record',content_base64:content.toString('base64'),sha256:sha(content),...extra});
 assert.equal(await repo.ready(),true);
 const personal={...file(original),title:'Fixture personal document',project_id:null};
 await request('/api/documents',null,401);
 const d=await request('/api/documents',tokenB,200,personal);
 assert.equal(d.version.revision,1);assert.equal(d.version.sha256,sha(original));assert.equal(d.replayed,false);
 assert.equal((await request('/api/documents',tokenB,200,personal)).id,d.id);
 await request('/api/documents',tokenB,409,{...personal,title:'Changed replay'});
 await request('/api/documents',tokenB,400,{...personal,request_id:randomUUID(),filename:'../escape.txt'});
 await request('/api/documents',tokenB,400,{...personal,request_id:randomUUID(),owner_id:actor});
 await request('/api/documents',tokenB,400,{...personal,request_id:randomUUID(),sha256:'0'.repeat(64)});
 await request('/api/documents/'+d.id,tokenA,404);
 await request('/api/documents/'+d.id+'/versions/1',tokenD,404);
 const append={...file(revised),expected_revision:1};
 const v=await request('/api/documents/'+d.id+'/versions',tokenB,200,append);assert.equal(v.version.revision,2);assert.equal(v.version.previous_revision,1);
 assert.equal((await request('/api/documents/'+d.id+'/versions',tokenB,200,append)).replayed,true);
 await request('/api/documents/'+d.id+'/versions',tokenB,409,{...append,note:'Changed replay'});
 await request('/api/documents/'+d.id+'/versions',tokenB,409,{...append,request_id:randomUUID()});
 const read=await request('/api/documents/'+d.id+'/versions/1',tokenB);assert.deepEqual(Buffer.from(read.content_base64,'base64'),original);
 assert.deepEqual(Buffer.from((await request('/api/documents/'+d.id+'/versions/2',tokenB)).content_base64,'base64'),revised);
 const detail=await request('/api/documents/'+d.id,tokenB);assert.equal(detail.document.current_revision,2);assert.equal(detail.versions.length,2);assert.ok(detail.versions.every(x=>!('content' in x)&&!('content_base64' in x)));
 const concurrent=await Promise.allSettled([repo.addVersion(member,d.id,{...file(original),expected_revision:2}),repo.addVersion(member,d.id,{...file(revised),expected_revision:2})]);
 assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1);assert.equal(concurrent.find(x=>x.status==='rejected').reason.status,409);
 await assert.rejects(runtimePool.query('UPDATE dice_documents.versions SET note=$2 WHERE document_id=$1',[d.id,'changed']),{code:'42501'});
 await assert.rejects(pool.query('UPDATE dice_documents.versions SET note=$2 WHERE document_id=$1',[d.id,'changed']),{code:'23514'});
 await assert.rejects(runtimePool.query('DELETE FROM dice_documents.documents WHERE id=$1',[d.id]),{code:'42501'});
 pass('private standalone document originals, immutable version chain, hash validation, retry and concurrent version control via authenticated API');
 // Existing project membership is necessary but never grants another user's
 // private document. The owner and project fixtures are synthetic.
 const pr={...file(original),title:'Fixture project document',project_id:project.project_id};
 await request('/api/documents',tokenD,403,pr);
 const dp=await request('/api/documents',tokenB,200,pr);
 await request('/api/documents/'+dp.id,tokenA,404);
 const page=await request('/api/documents?limit=1',tokenB);assert.equal(page.items.length,1);assert.ok(page.next_cursor);
 const next=await request('/api/documents?limit=1&after='+page.next_cursor,tokenB);assert.equal(next.items.length,1);assert.equal(next.next_cursor,null);assert.notEqual(next.items[0].id,page.items[0].id);
 await pool.query('UPDATE dice_tasks.projects SET archived_at=clock_timestamp() WHERE id=$1',[project.project_id]);
 assert.equal((await repo.detail(member,dp.id)).document.project_id,project.project_id);
 await assert.rejects(repo.addVersion(member,dp.id,{...file(revised),expected_revision:1}),{status:403});
 await pool.query('UPDATE dice_tasks.projects SET archived_at=NULL WHERE id=$1',[project.project_id]);
 await pool.query('DELETE FROM dice_tasks.project_members WHERE project_id=$1 AND user_id=$2',[project.project_id,member]);
 await assert.rejects(repo.readVersion(member,dp.id,1),{status:403});
 assert.ok(!(await repo.list(member)).items.some(x=>x.id===dp.id));
 await pool.query("INSERT INTO dice_tasks.project_members(project_id,user_id,role,added_by) VALUES($1,$2,'member',$3)",[project.project_id,member,actor]);
 assert.equal((await repo.readVersion(member,dp.id,1)).version.sha256,sha(original));
 assert.equal((await repo.list(other)).items.length,0);
 pass('document project scope, archive read-only, revocation, private ownership and independent pagination');
 return {id:d.id,original:original.toString('base64'),member,projectDocument:dp.id}
}
