// Deliberately bounded mboxrd subset. No MIME attachment extraction, HTML,
// remote content, PST parser, decompression, filesystem path or network access.
import {bad,fail,address,recipients,str,hash,instant} from './validation.mjs';
const allowedHeaders=new Set(['from','to','cc','date','subject','message-id','content-type','content-transfer-encoding','mime-version']);
const parseAddresses=v=>v?v.split(',').map(x=>address(x.trim())):[];
function parseMessage(text){
 const split=text.indexOf('\n\n');if(split<0||split>16384)throw bad('Invalid message header');
 const header=new Map();let last=null;
 for(const line of text.slice(0,split).split('\n')){
  if(/^[ \t]/.test(line)){if(last&&allowedHeaders.has(last))header.set(last,header.get(last)+' '+line.trim());continue}
  const m=line.match(/^([A-Za-z0-9-]+):[ \t]*(.*)$/);if(!m)throw bad('Invalid header line');
  last=m[1].toLowerCase();if(allowedHeaders.has(last)){if(header.has(last))throw bad('Duplicate header');header.set(last,m[2])}
 }
 const type=(header.get('content-type')??'text/plain').trim().toLowerCase();
 const encoding=(header.get('content-transfer-encoding')??'7bit').trim().toLowerCase();
 if(!/^text\/plain(?:\s*;\s*charset\s*=\s*"?(?:utf-8|us-ascii)"?)?$/.test(type)||!['7bit','8bit'].includes(encoding))throw fail(422,'Only plain UTF-8 or ASCII mboxrd supported');
 const from=address((header.get('from')??'').trim()),subject=str(header.get('subject')??'',998,0);
 if(/=\?[^?]+\?[bq]\?/i.test(subject))throw fail(422,'Encoded subject unsupported');
 const rawDate=header.get('date')??'';
 if(!/^(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s+)?\d{1,2}\s+[A-Za-z]{3}\s+\d{4}\s+\d\d:\d\d(?::\d\d)?\s+(?:[+-]\d{4}|GMT|UTC)$/i.test(rawDate)||!Number.isFinite(Date.parse(rawDate)))throw bad('Explicit message date required');
 const receivedAt=instant(new Date(rawDate).toISOString()),rs=recipients({to:parseAddresses(header.get('to')),cc:parseAddresses(header.get('cc'))});
 // The mboxrd convention quotes body lines starting with From or >From.
 const bodyText=str(text.slice(split+2).replace(/^>(>*From )/gm,'$1'),100000,0);
 const rfcMessageId=header.get('message-id')??null;
 if(rfcMessageId&&(!/^<[^<>\s]{1,498}>$/.test(rfcMessageId)))throw bad('Invalid Message-ID');
 const identity=hash(rfcMessageId?['rfc-id',rfcMessageId]:[from,receivedAt,subject,rs,bodyText]);
 return {remoteMessageId:'mboxrd:'+identity,remoteThreadId:'mboxrd:'+identity,rfcMessageId,receivedAt,folder:'archive',sender:from,subject,bodyText,recipients:rs,initialSync:true}
}
export function parseMboxArchive(raw){
 if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>2097152||raw.includes('\0')||raw.includes('\uFFFD'))throw bad('Invalid archive');
 const text=raw.replace(/\r\n/g,'\n');if(text.includes('\r'))throw bad();
 const lines=text.split('\n'),messages=[];let current=null;
 for(const line of lines){
  if(/^From \S+ [A-Z][a-z]{2} [A-Z][a-z]{2} +\d{1,2} \d\d:\d\d:\d\d \d{4}$/.test(line)){
   if(current!==null)messages.push(parseMessage(current.join('\n')));
   if(messages.length>=50)throw fail(422,'Archive batch exceeds 50 messages');current=[]
  }else{if(current===null)throw bad('Mboxrd separator required');if(line.startsWith('From '))throw fail(422,'Unescaped body separator');current.push(line)}
 }
 if(current===null)throw bad();messages.push(parseMessage(current.join('\n')));
 if(new Set(messages.map(x=>x.remoteMessageId)).size!==messages.length)throw fail(422,'Duplicate source identity in archive');
 return messages
}
