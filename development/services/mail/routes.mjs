import {fail} from './validation.mjs';
// Only mounted by an approved authenticated DICE adapter. Ingestion and bot worker are internal.
export async function mailRoute(s,{actor,method,url,body,idempotencyKey:k}){
 if(!url.pathname.startsWith('/api/phase2/v1/'))throw fail(404,'Not found');
 const p=url.pathname.replace(/^\/api\/phase2\/v1/,'');
 if(method==='GET'&&p==='/mail/accounts')return s.listMailboxes(actor);
 let attachment=p.match(/^\/mail\/(messages|shares)\/([^/]+)\/attachments\/([^/]+)$/);
 if(attachment&&method==='GET')return attachment[1]==='messages'?s.getAttachment(actor,attachment[2],attachment[3]):s.getSharedAttachment(actor,attachment[2],attachment[3]);
 let m=p.match(/^\/mail\/accounts\/([^/]+)\/(messages|drafts|senders|notification-preferences)$/);
 if(m){const [,id,kind]=m;if(method==='GET'&&kind==='messages')return s.listMessages(actor,id,{folder:url.searchParams.get('folder')??'inbox',query:url.searchParams.get('query')??'',unread:url.searchParams.get('unread')==='true',limit:url.searchParams.get('limit')});if(method==='GET'&&kind==='drafts')return s.listDrafts(actor,id);if(method==='GET'&&kind==='senders')return s.listSenders(actor,id);if(kind==='notification-preferences'){if(method==='GET')return s.getPreferences(actor,id);if(method==='PATCH')return s.setPreferences(actor,id,await body(),k)}}
 m=p.match(/^\/mail\/messages\/([^/]+)(?:\/(state|shares|reply-drafts))?$/);
 if(m){if(method==='GET'&&!m[2])return s.getMessage(actor,m[1]);if(method==='PATCH'&&m[2]==='state')return s.setState(actor,m[1],await body(),k);if(method==='POST'&&m[2]==='shares')return s.shareMail(actor,m[1],await body(),k);if(method==='POST'&&m[2]==='reply-drafts')return s.createReplyDraft(actor,m[1],await body(),k)}
 m=p.match(/^\/mail\/threads\/([^/]+)$/);if(m&&method==='GET')return s.getThread(actor,m[1]);
 m=p.match(/^\/mail\/shares\/([^/]+)(?:\/(revoke))?$/);if(m){if(method==='GET'&&!m[2])return s.getSharedMail(actor,m[1]);if(method==='POST'&&m[2])return s.revokeShare(actor,m[1],await body(),k)}
 m=p.match(/^\/mail\/notifications\/([^/]+)$/);if(m&&method==='GET')return s.getNotification(actor,m[1]);
 if(p==='/mail/drafts'&&method==='POST')return s.createDraft(actor,await body(),k);
 m=p.match(/^\/mail\/drafts\/([^/]+)(?:\/(send))?$/);if(m){if(!m[2]&&method==='GET')return s.getDraft(actor,m[1]);if(!m[2]&&method==='PATCH')return s.updateDraft(actor,m[1],await body(),k);if(m[2]&&method==='POST')throw fail(503,'External delivery unavailable; fixture queue is not a send API')}
 m=p.match(/^\/mail\/send-jobs\/([^/]+)(?:\/(cancel))?$/);if(m){if(!m[2]&&method==='GET')return s.getJob(actor,m[1]);if(m[2]&&method==='POST')return s.cancelJob(actor,m[1],await body(),k)}
 throw fail(404,'Not found')
}
