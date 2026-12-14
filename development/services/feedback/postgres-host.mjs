import {createPostgresFeedbackRepository,createPostgresFeedbackAttachmentStore} from './repository-postgres.mjs';
import {createFeedbackService} from './service.mjs';
import {createFeedbackRoute} from './routes.mjs';
import {fail} from './constants.mjs';
import {createFeedbackAutomationAuth,runFeedbackAutomation} from './automation.mjs';
import {ACCESS_PATH,automationInventory,manageAutomationAccess,restrictAutomation} from './automation-access.mjs';
export function createPostgresFeedbackHost(pool,{verifyImage,encryption,automation}={}){
 if(typeof verifyImage!=='function')throw TypeError('Full image decode verifier required');
 if(encryption?.keyId!=='feedback-v1'||!Buffer.isBuffer(encryption.key)||encryption.key.length!==32)throw TypeError('Feedback attachment encryption required');
 const authenticate=createFeedbackAutomationAuth(automation);
 const inventory=automationInventory(automation);
 return Object.freeze({
  automationEnabled:!!authenticate,
  async ready(){
   try{return await createPostgresFeedbackRepository(pool).ready()}catch{return false}
  },
  async handle(ctx){
   // Parse the bounded body BEFORE taking database locks. Re-check the session
   // after reading it through the existing authenticated host body helper.
   const principal=ctx.automation&&authenticate?authenticate(ctx):null;
   if(ctx.automation&&!principal)throw fail(404,'NOT_FOUND','Feedback automation unavailable');
   const payload=ctx.method==='GET'?undefined:await ctx.body();
   const client=await pool.connect();
   try{
    await client.query('BEGIN');
    await client.query("SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='15s'");
    // Feedback-only serialization prevents idempotency/duplicate-graph races.
    // GET takes a shared lock, so a role revocation cannot interleave with read.
    await client.query(ctx.method==='GET'?'SELECT pg_advisory_xact_lock_shared(174239,102)':'SELECT pg_advisory_xact_lock(174239,102)');
    const repo=createPostgresFeedbackRepository(client);
    const attachmentStore=createPostgresFeedbackAttachmentStore(client,{encryption});
    let result;
    if(principal){
      const restricted=await restrictAutomation(client,inventory,principal);
      result=await runFeedbackAutomation({...ctx,body:payload,principal:restricted,repo,attachmentStore,verifyImage});
    }else if(ctx.url.pathname===ACCESS_PATH){
      result=await manageAutomationAccess(client,repo,inventory,ctx,payload);
    }else{
      const route=createFeedbackRoute(createFeedbackService({repo,attachmentStore,verifyImage}));
      result=await route({...ctx,body:payload});
    }
    await ctx.verify?.();
    await client.query('COMMIT');
    if(principal&&ctx.method==='GET'){
      const view=result.raw?'image':result.images?'images':result.ticket?'ticket':'list';
      console.info(JSON.stringify({event:'feedback.automation.read',credential:principal.label,view}));
    }
    return result
   }catch(e){
    await client.query('ROLLBACK').catch(()=>{});
    if(e.code==='55P03'||e.code==='57014')throw fail(503,'BUSY','Feedback Center busy; retry');
    throw e
   }finally{client.release()}
  }
 })
}
