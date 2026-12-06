// Read-only, explicitly approved account links. The owner/admin provisioning
// workflow owns this registry; there is no name/email or implicit enrollment.
import {DatabaseSync} from 'node:sqlite';
import {statSync} from 'node:fs';
const deny=()=>Object.assign(Error('Account link unavailable'),{status:403});
export function openNativeOidcRegistry({path,issuer}={}){
 const u=new URL(issuer);
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||typeof path!=='string'||!path.startsWith('/'))throw TypeError('Invalid native OIDC registry configuration');
 const s=statSync(path);if(!s.isFile()||(s.mode&0o077))throw Error('Private approved OIDC registry required');
 const db=new DatabaseSync(path,{readOnly:true});
 try{
  const lookup=db.prepare('SELECT issuer,subject,dice_id,enabled,revision FROM doul_identity_links WHERE issuer=? AND subject=?');
  const reverse=db.prepare('SELECT count(*) AS n FROM doul_identity_links WHERE dice_id=?');
  function resolveProof(claims){
   if(claims?.iss!==issuer||typeof claims.sub!=='string'||!claims.sub||claims.sub.length>512)throw deny();
   const r=lookup.get(issuer,claims.sub);
   if(!r||r.enabled!==1||!Number.isSafeInteger(r.revision)||r.revision<1||reverse.get(r.dice_id).n!==1)throw deny();
   return Object.freeze({issuer,subject:r.subject,diceId:r.dice_id,taskId:null,linkRevision:r.revision})
  }
  function verifyProof(proof){
   const r=resolveProof({iss:proof?.issuer,sub:proof?.subject});
   if(proof.diceId!==r.diceId||proof.linkRevision!==r.linkRevision)throw deny();return r
  }
  return Object.freeze({resolveProof,verifyProof,close:()=>db.close()})
 }catch(e){db.close();throw e}
}
