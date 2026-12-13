import {bad,choice,address,envelope} from './validation.mjs';
// No Bcc inheritance, no recipient inference from a shared chat card.
// A reply to an outgoing/self-authored message needs a separate native flow.
export function replyDraftContent({kind,subject,sender,bodyText,receivedAt,recipients,ownAddresses,folder}){
 choice(kind,['reply','reply_all','forward']);
 const own=new Set(ownAddresses.map(x=>address(x).toLowerCase())),from=address(sender);
 if(kind!=='forward'&&(folder==='sent'||own.has(from.toLowerCase())))throw bad('Reply to outgoing/self-authored mail is not supported');
 const used=new Set(own),to=[],cc=[];
 function add(target,value){const a=address(value),key=a.toLowerCase();if(!used.has(key)){used.add(key);target.push(a)}}
 if(kind!=='forward')add(to,from);
 if(kind==='reply_all')for(const r of recipients){if(r.kind==='to')add(to,r.address);else if(r.kind==='cc')add(cc,r.address)}
 if(kind!=='forward'&&!to.length)throw bad('No reply recipient');
 const clean=subject.replace(/[\r\n]+/g,' '),prefix=kind==='forward'?'Fwd: ':'Re: ',already=kind==='forward'?/^fwd?:/i:/^re:/i;
 const nextSubject=(already.test(clean)?clean:prefix+clean).slice(0,998).replace(/[\uD800-\uDBFF]$/,'');
 // Keep original plain text; do not quote envelope fields or hidden recipients.
 const quote='\n\n--- Original message ---\nFrom: '+from+'\nDate: '+receivedAt+'\nSubject: '+clean+'\n\n'+bodyText;
 if(quote.length>100000)throw bad('Original text exceeds draft limit');
 return {envelope:envelope({to,cc,bcc:[],subject:nextSubject}),bodyText:quote}
}
