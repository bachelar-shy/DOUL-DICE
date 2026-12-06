// Pure provider-change planning. No live connection, credentials, mail body,
// delete, send, or cursor persistence. Host must hydrate and atomically apply.
const fail=(m='Invalid provider change page')=>Object.assign(Error(m),{status:422});
const str=(x,max=4096)=>{if(typeof x!=='string'||!x||x.length>max||/[\x00-\x1f\x7f]/.test(x))throw fail();return x};
const arr=(v,max=500)=>{if(!Array.isArray(v)||v.length>max)throw fail();return v};
const opaque=x=>x==null?null:str(x);
const numeric=x=>{x=str(x,100);if(!/^\d+$/.test(x))throw fail();return x};
export function planGmailHistory(page,{startHistoryId}={}){
 const start=numeric(startHistoryId);if(!page||typeof page!=='object')throw fail();
 const records=arr(page.history??[]);let last=BigInt(start);const changes=new Map();
 for(const r of records){
  const n=BigInt(numeric(r.id));if(n<=last)throw fail('History order invalid');last=n;
  for(const [field,kind] of [['messagesAdded','hydrate'],['labelsAdded','hydrate'],['labelsRemoved','hydrate'],['messagesDeleted','reconcile_missing']]){
   for(const item of arr(r[field]??[])){const id=str(item?.message?.id,500);changes.set(id,{id,action:kind})}
  }
 }
 if(changes.size>2000)throw fail('Change page too large');
 const next=opaque(page.nextPageToken),historyId=numeric(page.historyId);
 if(BigInt(historyId)<last)throw fail('History cursor regressed');
 return {provider:'gmail',changes:[...changes.values()],nextPageToken:next,checkpoint:next?null:historyId,requiresHydration:true,mayDelete:false}
}
// Microsoft delta links are opaque, but must remain on the approved origin and
// exact collection path, never followed to arbitrary hosts or endpoints.
export function approvedGraphLink(value,expectedPath){
 if(typeof expectedPath!=='string'||!/^\/v1\.0\/me\/mailFolders\/[^/]+\/messages\/delta$/.test(expectedPath))throw fail('Invalid collection scope');
 const u=new URL(str(value,8192));if(u.origin!=='https://graph.microsoft.com'||u.username||u.password||u.hash||u.pathname!==expectedPath)throw fail('Invalid delta link');
 return u.href
}
export function planGraphMailDelta(page,{collectionPath}={}){
 if(!page||typeof page!=='object')throw fail();
 const changes=arr(page.value??[]).map(r=>({id:str(r.id,500),action:r['@removed']?'reconcile_folder_membership':'hydrate'}));
 const n=page['@odata.nextLink'],d=page['@odata.deltaLink'];if(!!n===!!d)throw fail('Exactly one continuation required');
 return {provider:'microsoft',changes,nextPageToken:n?approvedGraphLink(n,collectionPath):null,checkpoint:d?approvedGraphLink(d,collectionPath):null,requiresHydration:true,mayDelete:false}
}
export function classifySyncFailure(provider,status){
 if(provider==='gmail'&&status===404||provider==='microsoft'&&status===410)return 'full_reconciliation_required';
 if(status===401||status===403)return 'reauthorize';
 if(status===429||status>=500)return 'retry_backoff';
 return 'review_required'
}
