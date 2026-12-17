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
 $('attach-toggle').disabled=!room||!!queued[room]||sending||fileReading;syncComposeToolState();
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
function fileSize(size){return size>=1024*1024?(size/1024/1024).toFixed(1)+' MB':size>=1024?(size/1024).toFixed(1)+' KB':size+' B'}
function filePresentation(filename){
 const ext=String(filename).split('.').pop().toLowerCase();
 const types={pdf:['PDF','pdf'],doc:['DOC','word'],docx:['DOC','word'],xls:['XLS','sheet'],xlsx:['XLS','sheet'],csv:['CSV','sheet'],ppt:['PPT','slides'],pptx:['PPT','slides'],zip:['ZIP','archive'],rar:['RAR','archive'],'7z':['7Z','archive'],dwg:['DWG','cad'],dxf:['DXF','cad'],rvt:['RVT','cad'],ifc:['IFC','cad'],txt:['TXT','plain']};
 return types[ext]||[(ext&&ext.length<=5?ext.toUpperCase():'FILE'),'plain']
}
function renderFileCard(item){
 const files=item.m.attachments||(item.m.attachment?[{...item.m.attachment,part:0}]:[]),box=item.fileBox;
 // Legacy transport uses file names as text when no caption was supplied.
 // Do not render that generated fallback as a separate chat bubble.
 const onlyFiles=files.length>0&&item.m.text===files.map(a=>a.filename).join(', ')&&!item.m.format?.length&&!item.m.mentions?.length&&!item.m.recalled&&!item.m.hidden;
 item.bubble.toggleAttribute('aria-hidden',onlyFiles);

 item.surface.classList.toggle('attachment-only',onlyFiles);
 const unavailable=item.m.attachments_unavailable===true;
 const fingerprint=JSON.stringify([files,unavailable,unavailable?uiLanguage():null]);
 if(item.fileFingerprint===fingerprint)return;item.fileFingerprint=fingerprint;box.replaceChildren();
 if(item.m.hidden||item.m.recalled)return;
 if(unavailable)box.append(textNode('p','note attachment-unavailable',t('Attachment unavailable')));
 for(const a of files){
  const card=document.createElement('div');card.className='file-card';card.dataset.part=String(a.part||0);const image=imageCandidate(a);card.classList.toggle('image-file-meta',image);
  const [label,type]=filePresentation(a.filename),mark=textNode('span','file-type-mark',label);mark.dataset.fileType=type;mark.setAttribute('aria-hidden','true');if(!image)card.append(mark);
  const desc=document.createElement('div');desc.className='file-description';const filename=textNode('button','file-name',a.filename);filename.type='button';filename.title=a.filename;desc.append(filename);card.append(desc);
  const textSupported=/\.(?:txt|csv|tsv|log|md|json)$/i.test(a.filename)&&a.size<=512*1024,pdfSupported=/\.pdf$/i.test(a.filename)&&a.size<=5*1024*1024;
  function previewFile(){if(!availableItem(item.m.id))return;if(image)openImageViewer(item.m.id,a.part||0);else if(textSupported)openTextPreview(item.m.id,a.part||0);else openFileInformation(item,a,pdfSupported)}
  filename.onclick=previewFile;card.addEventListener('click',e=>{if(!e.target.closest('button'))previewFile()});
  const info=document.createElement('div');info.className='file-info';info.append(textNode('span','note',fileSize(a.size)));
  const download=document.createElement('button');download.type='button';download.className='icon-button file-download';iconButton(download,'download','Download file');
  download.onclick=async()=>{const id=item.m.id,r=room,g=generation;if(!availableItem(id)||sharingRestricted())return;download.disabled=true;
   try{
    const res=await fetch(messagePath(id,'attachment',r)+'?part='+(a.part||0),{headers:{Authorization:'Bearer '+token}});
    if(!res.ok)throw Error('Attachment unavailable');const data=await res.blob();if(g!==generation||!availableItem(id))throw Error('Attachment unavailable');
    const url=URL.createObjectURL(data),link=document.createElement('a');link.href=url;link.download=a.filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
   }catch(e){notify(e.message)}finally{download.disabled=false}
  };if(textSupported){
   const preview=textNode('button','file-preview-button',t('Preview'));preview.type='button';preview.onclick=previewFile;info.append(preview)
  }
  info.append(download);desc.append(info);box.append(card);addImagePreview(card,item,a)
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


let fileInformationId=null,filePdfRequest=0,filePdfTask=null,filePdfAbort=null;
let filePdfPreviewActive=false;
function clearPdfPreview(){filePdfRequest++;filePdfAbort?.abort();filePdfAbort=null;filePdfPreviewActive=false;try{Promise.resolve(filePdfTask?.destroy()).catch(()=>{})}catch{}filePdfTask=null;const body=$('file-information-body');delete body.dataset.pdfPainted;for(const canvas of body.querySelectorAll?.('canvas')||[]){canvas.width=0;canvas.height=0}body.replaceChildren()}
function closePdfPreviewForRestriction(){if(filePdfPreviewActive)closeFileInformation()}
function closeFileInformation(id=null){if(id&&id!==fileInformationId)return;fileInformationId=null;clearPdfPreview();if($('file-information-dialog').open)$('file-information-dialog').close()}
async function renderPdfPreview(item,a){
 const id=item.m.id,part=a.part||0,r=room,g=generation,n=++filePdfRequest,body=$('file-information-body');body.replaceChildren(textNode('p','note','Loading PDF…'));
 try{
  if(!availableItem(id)||sharingRestricted())throw Error('PDF preview unavailable');
  filePdfAbort=new AbortController();const res=await fetch(messagePath(id,'attachment',r)+'?part='+part,{headers:{Authorization:'Bearer '+token},signal:filePdfAbort.signal});
  if(!res.ok||res.headers.get('content-type')!=='application/octet-stream')throw Error('PDF preview unavailable');
  const bytes=new Uint8Array(await res.arrayBuffer());if(bytes.length>5*1024*1024||g!==generation||!availableItem(id)||sharingRestricted()||n!==filePdfRequest)throw Error('PDF preview unavailable');
  const pdfjs=await import('/ui/v018/vendor/pdfjs-6.5.438/build/pdf.min.mjs');if(n!==filePdfRequest||!availableItem(id)||sharingRestricted())return;
  pdfjs.GlobalWorkerOptions.workerSrc='/ui/v018/vendor/pdfjs-6.5.438/build/pdf.worker.min.mjs';
  const loading=pdfjs.getDocument({data:bytes,cMapUrl:'/ui/v018/vendor/pdfjs-6.5.438/cmaps/',cMapPacked:true,standardFontDataUrl:'/ui/v018/vendor/pdfjs-6.5.438/standard_fonts/',wasmUrl:'/ui/v018/vendor/pdfjs-6.5.438/wasm/',isEvalSupported:false,enableXfa:false,stopAtErrors:true});filePdfTask=loading;
  const doc=await loading.promise;if(n!==filePdfRequest||g!==generation||!availableItem(id)||sharingRestricted())throw Error('PDF preview unavailable');
  if(doc.numPages<1||doc.numPages>20)throw Error('PDF exceeds preview page limit');body.replaceChildren();let pixels=0;
  for(let pageNumber=1;pageNumber<=doc.numPages;pageNumber++){
   const page=await doc.getPage(pageNumber),base=page.getViewport({scale:1}),scale=Math.min(1.5,1000/base.width,1400/base.height),viewport=page.getViewport({scale}),area=Math.ceil(viewport.width)*Math.ceil(viewport.height);
   if(area>2_000_000||pixels+area>12_000_000)throw Error('PDF exceeds preview size limit');pixels+=area;
   const canvas=document.createElement('canvas');canvas.className='pdf-preview-page';canvas.setAttribute('aria-label','Page '+pageNumber);canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);body.append(canvas);
   const task=page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport,annotationMode:pdfjs.AnnotationMode.DISABLE});await task.promise;
   if(n!==filePdfRequest||g!==generation||!availableItem(id)||sharingRestricted())throw Error('PDF preview unavailable');
  }
  if(n!==filePdfRequest||g!==generation||!availableItem(id)||sharingRestricted())throw Error('PDF preview unavailable');body.dataset.pdfPainted='true';
 }catch(e){if(n===filePdfRequest&&$('file-information-dialog').open){clearPdfPreview();const [label,type]=filePresentation(a.filename),mark=textNode('span','file-type-mark',label);mark.dataset.fileType=type;const detail=document.createElement('div');detail.className='file-information-meta';detail.append(textNode('strong','',a.filename),textNode('span','note',fileSize(a.size)));body.append(mark,detail,textNode('p','note file-information-note',e.message==='PDF exceeds preview page limit'||e.message==='PDF exceeds preview size limit'?e.message:'PDF preview is unavailable. Download the file to view it.'))}}
}
function openFileInformation(item,a,pdfSupported=false){
 if(!availableItem(item.m.id))return;
 clearPdfPreview();
 fileInformationId=item.m.id;const body=$('file-information-body');body.replaceChildren();
 const [label,type]=filePresentation(a.filename),mark=textNode('span','file-type-mark',label);mark.dataset.fileType=type;
 const detail=document.createElement('div');detail.className='file-information-meta';detail.append(textNode('strong','',a.filename),textNode('span','note',fileSize(a.size)));
 body.append(mark,detail,textNode('p','note file-information-note',pdfSupported?'Preparing secure PDF preview…':t('Preview is not available for this file type.')));
 const button=$('file-information-download');button.disabled=sharingRestricted();button.onclick=()=>{if(!availableItem(item.m.id)||sharingRestricted())return;const card=Array.from(item.fileBox.querySelectorAll('.file-card')).find(c=>c.querySelector('.file-name')?.textContent===a.filename&&Number(c.dataset.part)===Number(a.part||0));card?.querySelector('.file-download')?.click()};
 if(!$('file-information-dialog').open)$('file-information-dialog').showModal();if(pdfSupported){filePdfPreviewActive=true;renderPdfPreview(item,a)}
}
function initFileInformation(){$('file-information-close').onclick=()=>closeFileInformation();$('file-information-dialog').addEventListener('close',()=>{fileInformationId=null;clearPdfPreview()})}
