// Plain textarea + structured range selection and a safe formatted preview.
const formatDrafts=new Map(),formatKinds=['bold','italic','underline','strike','code'];
function draftFormat(){return formatDrafts.get(room)||{text:$('text').value,ranges:[]}}
function normalizeFormats(ranges){const result=[];for(const r of [...ranges].sort((a,b)=>a.style.localeCompare(b.style)||a.start-b.start||a.end-b.end)){const last=result.at(-1);if(last?.style===r.style&&last.end>=r.start)last.end=Math.max(last.end,r.end);else result.push({...r})}return result}
// Discover only explicit web URLs; keep the stored message and its UTF-16 offsets intact.
function findMessageLinks(text,excluded=[]){
 const links=[];
 for(const match of text.matchAll(/(?:https?:\/\/|www\.)[^\s<>"'\x60\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]+/giu)){
  const start=match.index;
  if(start&&/[\p{L}\p{N}_@]/u.test(text.slice(0,start).at(-1)))continue;
  let label=match[0];
  // Leave sentence punctuation and unmatched closing brackets outside the link.
  while(label){
   const before=label;
   label=label.replace(/[.,!?;:…，。！？；：、]+$/u,'');
   for(const [left,right] of [['(',')'],['[',']'],['{','}'],['（','）'],['【','】'],['《','》']]){
    if(label.endsWith(right)&&label.split(right).length>label.split(left).length)label=label.slice(0,-right.length)
   }
   if(before===label)break
  }
  const end=start+label.length;
  if(!label||label.includes('\\')||excluded.some(r=>r.start<end&&start<r.end))continue;
  try{
   const url=new URL(/^www\./i.test(label)?'https://'+label:label);
   if(!['http:','https:'].includes(url.protocol)||!url.hostname||url.username||url.password)continue;
   links.push({start,end,label,href:url.href})
  }catch{}
 }
 return links
}
function messageLinkAnchor(link){
 const a=document.createElement('a');
 a.className='message-url';a.href=link.href;a.title=link.label;a.target='_blank';a.rel='noopener noreferrer';
 a.addEventListener('click',e=>{
  if(a.closest('#timeline.selecting')){e.preventDefault();return}
  if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  const url=new URL(a.href);
  if(url.origin!==location.origin||url.pathname!=='/')return;
  const internal=parseMessageLink(url.search);
  if(!internal||!person||dedicatedChatId&&dedicatedChatId!==internal.roomId)return;
  e.preventDefault();
  followInitialLink(internal)
 });
 return a
}
function renderFormatted(el,text,ranges=[],mentions=[]){
 el.replaceChildren();const valid=ranges.filter(r=>formatKinds.includes(r.style)&&Number.isInteger(r.start)&&Number.isInteger(r.end)&&r.start>=0&&r.end<=text.length&&r.start<r.end);
 const marked=mentions.filter(r=>Number.isSafeInteger(r.start)&&Number.isSafeInteger(r.end)&&r.start>=0&&r.end<=text.length&&text.slice(r.start,r.end)===r.label);
 const links=findMessageLinks(text,[...valid.filter(r=>r.style==='code'),...marked]);
 if(!valid.length&&!marked.length&&!links.length){el.textContent=text;return}
 const cuts=[...new Set([0,text.length,...valid.flatMap(r=>[r.start,r.end]),...marked.flatMap(r=>[r.start,r.end]),...links.flatMap(r=>[r.start,r.end])])].sort((a,b)=>a-b);
 let currentLink=null,container=el;
 for(let i=1;i<cuts.length;i++){
  const a=cuts[i-1],b=cuts[i],link=links.find(r=>r.start<=a&&r.end>=b)||null;
  if(link!==currentLink){currentLink=link;container=link?messageLinkAnchor(link):el;if(link)el.append(container)}
  const classes=[...new Set(valid.filter(r=>r.start<=a&&r.end>=b).map(r=>'fmt-'+r.style))];
  if(marked.some(r=>r.start<=a&&r.end>=b))classes.push('mention-token');
  if(classes.length)container.append(textNode('span',classes.join(' '),text.slice(a,b)));else container.append(document.createTextNode(text.slice(a,b)))
 }
}
function showDraftLinks(d){
 const el=$('draft-links');if(!el)return;
 const links=room?findMessageLinks(d.text,[...d.ranges.filter(r=>r.style==='code'),...(mentionDrafts.get(room)?.spans||[])]):[];
 const key=JSON.stringify(links);
 if(el.dataset.fingerprint===key)return;
 el.dataset.fingerprint=key;el.replaceChildren();
 for(const link of links){const a=messageLinkAnchor(link);a.textContent=link.label;el.append(a)}
}
function reconcileFormat(){
 if(!room)return;const d=draftFormat(),next=$('text').value;if(d.text===next)return;
 let left=0,right=0;while(left<d.text.length&&left<next.length&&d.text[left]===next[left])left++;
 while(right<d.text.length-left&&right<next.length-left&&d.text[d.text.length-1-right]===next[next.length-1-right])right++;
 const end=d.text.length-right,delta=next.length-d.text.length,updated=[];
 // Keep formatting on unaffected characters. Changed text is deliberately unformatted.
 for(const r of d.ranges){
  if(r.start<left)updated.push({...r,end:Math.min(r.end,left)});
  if(r.end>end)updated.push({...r,start:Math.max(r.start,end)+delta,end:r.end+delta})
 }
 formatDrafts.set(room,{text:next,ranges:normalizeFormats(updated.filter(r=>r.end>r.start))})
}
function formatPayload(){reconcileFormat();return draftFormat().ranges}
function showFormat(){
 const d=queued[room]?{text:queued[room].text,ranges:queued[room].format||[]}:draftFormat();
 renderFormatted($('format-preview'),d.ranges.length?d.text:'',d.ranges);showDraftLinks(d);
 const a=$('text').selectionStart,b=$('text').selectionEnd;
 for(const button of $('format-bar').querySelectorAll('[data-format]')){
  button.disabled=!room||sending||!!queued[room];
  button.setAttribute('aria-pressed',String(a<b&&d.ranges.some(r=>r.style===button.dataset.format&&r.start<=a&&r.end>=b)))
 }
 $('format-clear').disabled=!room||sending||!!queued[room]||!d.ranges.length
}
function applyFormat(style){
 if(!room||sending||queued[room])return;
 reconcileFormat();const el=$('text'),a=el.selectionStart,b=el.selectionEnd,d=draftFormat();if(a===b){notify('Select text to format');return}
 const remove=d.ranges.some(r=>r.style===style&&r.start<=a&&r.end>=b);
 let ranges=d.ranges;
 if(remove){ranges=ranges.flatMap(r=>r.style!==style||r.end<=a||r.start>=b?[r]:[...(r.start<a?[{...r,end:a}]:[]),...(r.end>b?[{...r,start:b}]:[])])}
 else ranges=[...ranges,{style,start:a,end:b}];
 ranges=normalizeFormats(ranges);if(ranges.length>80)return;
 formatDrafts.set(room,{text:el.value,ranges});showFormat();saveDrafts();el.focus();el.setSelectionRange(a,b)
}
function initFormatUI(){
 const links=document.createElement('div');links.id='draft-links';$('form').after(links);
 $('format-toggle').onclick=()=>{const hidden=$('format-bar').classList.toggle('hidden');$('format-toggle').setAttribute('aria-expanded',String(!hidden));showFormat()};
 for(const b of $('format-bar').querySelectorAll('[data-format]')){b.onmousedown=e=>e.preventDefault();b.onclick=()=>applyFormat(b.dataset.format)}
 $('format-clear').onclick=()=>{if(!room||sending||queued[room])return;formatDrafts.set(room,{text:$('text').value,ranges:[]});showFormat();saveDrafts()};
 $('text').addEventListener('input',()=>{reconcileFormat();showFormat()});
 $('text').addEventListener('select',showFormat);
 $('text').addEventListener('keydown',e=>{if(!e.isComposing&&!e.altKey&&!e.shiftKey&&(e.ctrlKey||e.metaKey)&&['b','i','u'].includes(e.key.toLowerCase())){e.preventDefault();$('format-bar').classList.remove('hidden');$('format-toggle').setAttribute('aria-expanded','true');applyFormat({b:'bold',i:'italic',u:'underline'}[e.key.toLowerCase()])}})
}
