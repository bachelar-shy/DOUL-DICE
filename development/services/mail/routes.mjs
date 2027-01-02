import {fail} from './validation.mjs';
// Only mounted by an approved authenticated DICE adapter. Ingestion and bot worker are internal.
export async function mailRoute(s,{actor,method,url,body,idempotencyKey:k}){
 if(!url.pathname.startsWith('/api/phase2/v1/'))throw fail(404,'Not found');
 const p=url.pathname.replace(/^\/api\/phase2\/v1/,'');
 if(method==='GET'&&p==='/mail/accounts')return s.listMailboxes(actor);
 let organization=p.match(/^\/mail\/accounts\/([^/]+)\/(folders|smart-inbox)(?:\/([^/]+))?$/);
 if(organization){const [,mb,kind,id]=organization;if(kind==='folders'){if(method==='GET'&&!id)return s.foldersSmart.listFolders(actor,mb);if(method==='POST'&&!id)return s.foldersSmart.setFolder(actor,mb,null,await body(),k);if(method==='PATCH'&&id)return s.foldersSmart.setFolder(actor,mb,id,await body(),k)}if(kind==='smart-inbox'&&!id){if(method==='GET')return s.foldersSmart.getSmart(actor,mb);if(method==='PATCH')return s.foldersSmart.setSmart(actor,mb,await body(),k)}}
 organization=p.match(/^\/mail\/messages\/([^/]+)\/(custom-folder|smart-classification)$/);
 if(organization){const [,id,kind]=organization;if(method==='GET')return kind==='custom-folder'?s.foldersSmart.getMembership(actor,id):s.foldersSmart.getClassification(actor,id);if(method==='POST')return kind==='custom-folder'?s.foldersSmart.moveMessage(actor,id,await body(),k):s.foldersSmart.classify(actor,id,await body(),k)}
 let auto=p.match(/^\/mail\/accounts\/([^/]+)\/auto-share(?:\/([^/]+)\/disable)?$/);
 if(auto){if(method==='GET'&&!auto[2])return s.autoShare.list(actor,auto[1]);if(method==='POST'&&!auto[2])return s.autoShare.create(actor,auto[1],await body(),k);if(method==='POST'&&auto[2])return s.autoShare.disable(actor,auto[1],auto[2],await body(),k)}
 let personal=p.match(/^\/mail\/accounts\/([^/]+)\/personal\/(label|contact|signature|template|filter)(?:\/([^/]+))?$/);
 if(personal){if(method==='GET'&&!personal[3])return s.personal.list(actor,personal[1],personal[2]);if(method==='POST'&&!personal[3])return s.personal.set(actor,personal[1],null,{...await body(),kind:personal[2]},k);if(method==='PATCH'&&personal[3])return s.personal.set(actor,personal[1],personal[3],{...await body(),kind:personal[2]},k)}
 personal=p.match(/^\/mail\/messages\/([^/]+)\/labels(?:\/([^/]+))?$/);
 if(personal){if(method==='GET'&&!personal[2])return s.personal.messageLabels(actor,personal[1]);if(method==='POST'&&personal[2])return s.personal.setLabel(actor,personal[1],personal[2],await body(),k)}
 personal=p.match(/^\/mail\/accounts\/([^/]+)\/labels\/([^/]+)\/messages$/);
 if(personal&&method==='GET')return s.personal.listLabelMessages(actor,personal[1],personal[2]);
 let attachment=p.match(/^\/mail\/(messages|shares)\/([^/]+)\/attachments\/([^/]+)$/);
 if(attachment&&method==='GET')return attachment[1]==='messages'?s.getAttachment(actor,attachment[2],attachment[3]):s.getSharedAttachment(actor,attachment[2],attachment[3]);
 let m=p.match(/^\/mail\/accounts\/([^/]+)\/(messages|drafts|senders|notification-preferences)$/);
 if(m){const [,id,kind]=m;if(method==='GET'&&kind==='messages')return s.listMessages(actor,id,{folder:url.searchParams.get('folder')??'inbox',query:url.searchParams.get('query')??'',unread:url.searchParams.get('unread')==='true',starred:url.searchParams.get('starred')==='true',labelId:url.searchParams.get('labelId'),customFolderId:url.searchParams.get('customFolderId'),smartBucket:url.searchParams.get('smartBucket'),limit:url.searchParams.get('limit'),order:url.searchParams.get('order')??'newest',after:url.searchParams.get('after'),from:url.searchParams.get('from'),subject:url.searchParams.get('subject')??'',since:url.searchParams.get('since'),before:url.searchParams.get('before'),hasAttachments:url.searchParams.get('hasAttachments')??'any'});if(method==='GET'&&kind==='drafts')return s.listDrafts(actor,id);if(method==='GET'&&kind==='senders')return s.listSenders(actor,id);if(kind==='notification-preferences'){if(method==='GET')return s.getPreferences(actor,id);if(method==='PATCH')return s.setPreferences(actor,id,await body(),k)}}
 m=p.match(/^\/mail\/messages\/([^/]+)(?:\/(state|shares|reply-drafts))?$/);
 if(m){if(method==='GET'&&!m[2])return s.getMessage(actor,m[1]);if(method==='PATCH'&&m[2]==='state')return s.setState(actor,m[1],await body(),k);if(method==='POST'&&m[2]==='shares')return s.shareMail(actor,m[1],await body(),k);if(method==='POST'&&m[2]==='reply-drafts')return s.createReplyDraft(actor,m[1],await body(),k)}
 m=p.match(/^\/mail\/threads\/([^/]+)$/);if(m&&method==='GET')return s.getThread(actor,m[1]);
 m=p.match(/^\/mail\/shares\/([^/]+)(?:\/(revoke))?$/);if(m){if(method==='GET'&&!m[2])return s.getSharedMail(actor,m[1]);if(method==='POST'&&m[2])return s.revokeShare(actor,m[1],await body(),k)}
 m=p.match(/^\/mail\/chat-cards\/([^/]+)$/);if(m&&method==='GET')return s.getChatCard(actor,decodeURIComponent(m[1]));
 m=p.match(/^\/mail\/notifications\/([^/]+)$/);if(m&&method==='GET')return s.getNotification(actor,m[1]);
 let upload=p.match(/^\/mail\/drafts\/([^/]+)\/uploads\/([^/]+)$/);if(upload&&method==='GET')return s.getDraftUpload(actor,upload[1],upload[2]);
 upload=p.match(/^\/mail\/accounts\/([^/]+)\/draft-content-capabilities$/);if(upload&&method==='GET')return s.draftContentCapabilities(actor,upload[1]);
 let imp=p.match(/^\/mail\/accounts\/([^/]+)\/(import-capabilities|import-mbox)$/);if(imp){if(imp[2]==='import-capabilities'&&method==='GET')return s.importCapabilities(actor,imp[1]);if(imp[2]==='import-mbox'&&method==='POST')return s.importMbox(actor,imp[1],await body(),k)}
 imp=p.match(/^\/mail\/messages\/([^/]+)\/share-capabilities$/);if(imp&&method==='GET')return s.shareCapabilities(actor,imp[1]);
 if(p==='/mail/drafts'&&method==='POST')return s.createDraft(actor,await body(),k);
 m=p.match(/^\/mail\/drafts\/([^/]+)(?:\/(send|discard))?$/);if(m){if(!m[2]&&method==='GET')return s.getDraft(actor,m[1]);if(!m[2]&&method==='PATCH')return s.updateDraft(actor,m[1],await body(),k);if(m[2]==='discard'&&method==='POST')return s.discardDraft(actor,m[1],await body(),k);if(m[2]==='send'&&method==='POST'){if(typeof s.sendInternalOfficeDraft!=='function')throw fail(503,'Internal Mail delivery is disabled');return s.sendInternalOfficeDraft(actor,m[1],await body(),k)}}
 m=p.match(/^\/mail\/send-jobs\/([^/]+)(?:\/(cancel))?$/);if(m){if(!m[2]&&method==='GET')return s.getJob(actor,m[1]);if(m[2]&&method==='POST')return s.cancelJob(actor,m[1],await body(),k)}
 throw fail(404,'Not found')
}
