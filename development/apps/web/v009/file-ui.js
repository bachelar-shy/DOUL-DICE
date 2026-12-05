const fileDrafts=new Map();let fileReading=false;
function showFileDraft(){
 const a=queued[room]?.attachment||fileDrafts.get(room);$('attachment-pending').classList.toggle('hidden',!a);
 $('attachment-name').textContent=a?a.filename:'';
 $('attachment-remove').disabled=!!queued[room]||sending;
 $('attach-toggle').disabled=!room||!!queued[room]||sending||fileReading;
}
function toBase64(bytes){
 let binary='';const chunk=8192;
 for(let i=0;i<bytes.length;i+=chunk)binary+=String.fromCharCode(...bytes.subarray(i,i+chunk));
 return btoa(binary)
}
async function prepareFile(file,r,g){
 if(!file||!r||sending||queued[r]||fileReading)return;
 if(!file.size||file.size>5*1024*1024){notify('Attachment exceeds 5 MB');return}
 fileReading=true;showFileDraft();
 try{const bytes=new Uint8Array(await file.arrayBuffer());if(g!==generation||r!==room||queued[r])return;
  fileDrafts.set(r,{filename:file.name,data:toBase64(bytes)});showFileDraft()
 }catch(e){notify('Could not read file')}finally{fileReading=false;showFileDraft()}
}
function fileSize(size){return size>=1024*1024?(size/1024/1024).toFixed(1)+' MB':Math.max(1,Math.round(size/1024))+' KB'}
function renderFileCard(item){
 const a=item.m.attachment,box=item.fileBox;
 const fingerprint=a?JSON.stringify(a):'';
 if(item.fileFingerprint===fingerprint)return;item.fileFingerprint=fingerprint;box.replaceChildren();
 if(!a||item.m.hidden||item.m.recalled)return;
 const card=document.createElement('div');card.className='file-card';card.append(icon('file'));
 const desc=document.createElement('div');desc.className='file-description';desc.append(textNode('strong','',a.filename),textNode('span','note',fileSize(a.size)));card.append(desc);
 const download=document.createElement('button');download.type='button';download.className='icon-button';iconButton(download,'download','Download file');
 download.onclick=async()=>{const id=item.m.id,r=room;if(!availableItem(id))return;
  download.disabled=true;
  try{
   const res=await fetch(messagePath(id,'attachment',r),{headers:{Authorization:'Bearer '+token}});
   if(!res.ok)throw Error('Attachment unavailable');
   const data=await res.blob();const url=URL.createObjectURL(data),link=document.createElement('a');link.href=url;link.download=a.filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
  }catch(e){notify(e.message)}finally{download.disabled=false}
 };card.append(download);box.append(card)
}
function initFileUI(){
 $('attach-toggle').onclick=()=>{if(room&&!sending&&!queued[room]&&!fileReading)$('file-input').click()};
 $('file-input').onchange=e=>{const file=e.target.files?.[0];e.target.value='';prepareFile(file,room,generation)};
 $('attachment-remove').onclick=()=>{if(!queued[room]&&!sending){fileDrafts.delete(room);showFileDraft()}};
}
