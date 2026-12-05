const fileDrafts=new Map();let fileReading=false;
function pendingFiles(){return queued[room]?.attachments||(queued[room]?.attachment?[queued[room].attachment]:fileDrafts.get(room)||[])}
function showFileDraft(){
 const files=pendingFiles(),list=$('attachment-name');$('attachment-pending').classList.toggle('hidden',!files.length);
 list.replaceChildren();for(const [i,a] of files.entries()){
  const chip=document.createElement('div');chip.className='attachment-chip';chip.append(textNode('span','',a.filename));
  if(files.length>1){const b=textNode('button','','×');b.type='button';b.setAttribute('aria-label',t('Remove attachment')+' '+a.filename);b.disabled=!!queued[room]||sending;b.onclick=()=>{if(!queued[room]&&!sending){fileDrafts.set(room,files.filter((_,k)=>k!==i));showFileDraft()}};chip.append(b)}
  list.append(chip)
 }
 $('attachment-remove').disabled=!!queued[room]||sending;
 $('attach-toggle').disabled=!room||!!queued[room]||sending||fileReading;
}
function toBase64(bytes){let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(binary)}
async function prepareFiles(newFiles,r,g){
 if(!newFiles.length||!r||sending||queued[r]||fileReading)return;
 const old=fileDrafts.get(r)||[];
 if(old.length+newFiles.length>5){notify('Select up to five files');return}
 const bytes=old.reduce((n,a)=>n+a.size,0)+newFiles.reduce((n,a)=>n+a.size,0);
 if(newFiles.some(x=>!x.size)||bytes>5*1024*1024){notify('Total attachments exceed 5 MB');return}
 fileReading=true;showFileDraft();
 try{
  const files=[];for(const file of newFiles){files.push({filename:file.name||'clipboard-image.png',data:toBase64(new Uint8Array(await file.arrayBuffer())),size:file.size})}
  if(g!==generation||r!==room||queued[r])return;fileDrafts.set(r,[...old,...files]);showFileDraft()
 }catch(e){notify('Could not read file')}finally{fileReading=false;showFileDraft()}
}
function fileSize(size){return size>=1024*1024?(size/1024/1024).toFixed(1)+' MB':Math.max(1,Math.round(size/1024))+' KB'}
function renderFileCard(item){
 const files=item.m.attachments||(item.m.attachment?[{...item.m.attachment,part:0}]:[]),box=item.fileBox;
 const fingerprint=JSON.stringify(files);if(item.fileFingerprint===fingerprint)return;item.fileFingerprint=fingerprint;box.replaceChildren();
 if(item.m.hidden||item.m.recalled)return;
 for(const a of files){
  const card=document.createElement('div');card.className='file-card';card.append(icon('file'));
  const desc=document.createElement('div');desc.className='file-description';desc.append(textNode('strong','',a.filename),textNode('span','note',fileSize(a.size)));card.append(desc);
  const download=document.createElement('button');download.type='button';download.className='icon-button file-download';iconButton(download,'download','Download file');
  download.onclick=async()=>{const id=item.m.id,r=room,g=generation;if(!availableItem(id)||sharingRestricted())return;download.disabled=true;
   try{
    const res=await fetch(messagePath(id,'attachment',r)+'?part='+(a.part||0),{headers:{Authorization:'Bearer '+token}});
    if(!res.ok)throw Error('Attachment unavailable');const data=await res.blob();if(g!==generation||!availableItem(id))throw Error('Attachment unavailable');
    const url=URL.createObjectURL(data),link=document.createElement('a');link.href=url;link.download=a.filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
   }catch(e){notify(e.message)}finally{download.disabled=false}
  };card.append(download);box.append(card);addImagePreview(card,item,a)
 }
}
function initFileUI(){
 $('attach-toggle').onclick=()=>{if(room&&!sending&&!queued[room]&&!fileReading)$('file-input').click()};
 $('file-input').onchange=e=>{const files=Array.from(e.target.files||[]);e.target.value='';prepareFiles(files,room,generation)};
 $('attachment-remove').onclick=()=>{if(!queued[room]&&!sending){fileDrafts.delete(room);showFileDraft()}};
 $('text').addEventListener('paste',e=>{const files=Array.from(e.clipboardData?.files||[]);if(files.length){e.preventDefault();prepareFiles(files,room,generation)}});
 const composer=document.querySelector('.composer');
 composer.addEventListener('dragover',e=>{if(Array.from(e.dataTransfer?.types||[]).includes('Files')){e.preventDefault();composer.classList.add('drag-files')}});
 composer.addEventListener('dragleave',e=>{if(!composer.contains(e.relatedTarget))composer.classList.remove('drag-files')});
 composer.addEventListener('drop',e=>{const files=Array.from(e.dataTransfer?.files||[]);composer.classList.remove('drag-files');if(files.length){e.preventDefault();prepareFiles(files,room,generation)}})
}
