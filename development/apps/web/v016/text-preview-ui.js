let textPreviewRequest=0,textPreviewMessage=null;
async function openTextPreview(id,part){
 if(!availableItem(id))return;const r=room,g=generation,n=++textPreviewRequest;
 textPreviewMessage=id;$('text-preview-title').textContent=t('Preview');$('text-preview-body').textContent=t('Loading…');$('text-preview-dialog').showModal();
 try{const d=await api(messagePath(id,'text-preview',r)+'?part='+part);if(n!==textPreviewRequest||g!==generation||!availableItem(id)||!$('text-preview-dialog').open)return;$('text-preview-title').textContent=d.filename;$('text-preview-body').textContent=d.text}
 catch(e){if(n===textPreviewRequest)$('text-preview-body').textContent=t(e.message)}
}
function closeTextPreview(id=null){if(id&&textPreviewMessage!==id)return;textPreviewRequest++;textPreviewMessage=null;if($('text-preview-dialog').open)$('text-preview-dialog').close();$('text-preview-body').textContent=''}
function initTextPreviewUI(){$('text-preview-close').onclick=()=>closeTextPreview();$('text-preview-dialog').addEventListener('close',()=>{textPreviewRequest++;textPreviewMessage=null;$('text-preview-body').textContent=''})}
