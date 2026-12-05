const mediaURLs=new Map(),mediaPending=new Map();let mediaGallery=[],mediaIndex=0,mediaZoom=1,mediaRequest=0;
function imageCandidate(a){return ['image/png','image/jpeg'].includes(a.mime)}
function releaseMedia(){mediaRequest++;for(const u of mediaURLs.values())URL.revokeObjectURL(u);mediaURLs.clear();mediaPending.clear();mediaObserver?.disconnect();mediaGallery=[];if($('image-dialog').open)$('image-dialog').close();$('viewer-image').removeAttribute('src')}
function mediaKey(id,part){return id+':'+part}
function removeMessageMedia(id){for(const [k,u] of mediaURLs)if(k.startsWith(id+':')){URL.revokeObjectURL(u);mediaURLs.delete(k)}if($('image-dialog').open&&mediaGallery[mediaIndex]?.id===id)$('image-dialog').close()}
async function imageURL(id,a){
 const key=mediaKey(id,a.part||0),g=generation,r=room;
 if(!availableItem(id))throw Error('Attachment unavailable');
 if(mediaURLs.has(key))return mediaURLs.get(key);
 if(mediaPending.has(key))return mediaPending.get(key);
 const promise=(async()=>{
  const res=await fetch(messagePath(id,'attachment',r)+'?preview=1&part='+(a.part||0),{headers:{Authorization:'Bearer '+token}});
  if(!res.ok||!['image/png','image/jpeg'].includes(res.headers.get('content-type')))throw Error('Image preview unavailable');
  const blob=await res.blob();if(blob.size>5*1024*1024||g!==generation||!availableItem(id))throw Error('Attachment unavailable');
  const url=URL.createObjectURL(blob);mediaURLs.set(key,url);
  // Bound memory to 30 visible/recent images; reset on every room switch.
  while(mediaURLs.size>30){const old=mediaURLs.keys().next().value;if(old===key)break;URL.revokeObjectURL(mediaURLs.get(old));mediaURLs.delete(old)}
  return url
 })();
 mediaPending.set(key,promise);try{return await promise}finally{if(mediaPending.get(key)===promise)mediaPending.delete(key)}
}
let mediaObserver=null;
function createMediaObserver(){return new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){mediaObserver.unobserve(e.target);const load=e.target.mediaLoad;if(load)load()}},{root:$('timeline'),rootMargin:'120px'})}
function addImagePreview(card,item,a){
 if(!imageCandidate(a))return;
 const id=item.m.id,g=generation,button=document.createElement('button');button.type='button';button.className='image-thumb';button.setAttribute('aria-label',t('View image')+' '+a.filename);
 const img=document.createElement('img');img.alt=a.filename;img.decoding='async';const fallback=textNode('span','note',t('View image'));button.append(fallback,img);img.hidden=true;
 button.mediaLoad=async()=>{try{const u=await imageURL(id,a);if(g!==generation||!button.isConnected||!availableItem(id))return;img.src=u;img.hidden=false;fallback.hidden=true;img.onerror=()=>{img.hidden=true;fallback.hidden=false}}catch{}};
 button.onclick=()=>openImageViewer(id,a.part||0);card.before(button);mediaObserver.observe(button)
}
function buildGallery(){return [...rendered.values()].flatMap(item=>availableItem(item.m.id)?(item.m.attachments||[]).filter(imageCandidate).map(a=>({id:item.m.id,a})):[])}
async function viewGallery(){
 const index=mediaIndex,n=++mediaRequest,entry=mediaGallery[index];if(!entry)return;
 mediaZoom=1;$('viewer-image').removeAttribute('src');$('viewer-image').style.width='';$('viewer-image').style.maxWidth='100%';$('viewer-image').style.maxHeight='100%';$('viewer-name').textContent=entry.a.filename;$('viewer-counter').textContent=(index+1)+' / '+mediaGallery.length;$('viewer-prev').disabled=index===0;$('viewer-next').disabled=index===mediaGallery.length-1;$('viewer-status').textContent=t('Loading image…');
 try{const url=await imageURL(entry.id,entry.a);if(n!==mediaRequest||!$('image-dialog').open)return;$('viewer-image').src=url;$('viewer-status').textContent=''}catch(e){if(n===mediaRequest)$('viewer-status').textContent=t(e.message)}
}
function openImageViewer(id,part){
 mediaGallery=buildGallery();mediaIndex=mediaGallery.findIndex(x=>x.id===id&&(x.a.part||0)===part);if(mediaIndex<0)return;
 if(!$('image-dialog').open)$('image-dialog').showModal();viewGallery()
}
function changeImage(step){const n=mediaIndex+step;if(n>=0&&n<mediaGallery.length){mediaIndex=n;viewGallery()}}
function zoomImage(step){mediaZoom=Math.max(1,Math.min(4,mediaZoom+step));const img=$('viewer-image');if(mediaZoom===1){img.style.width='';img.style.maxWidth='100%';img.style.maxHeight='100%'}else{img.style.maxWidth='none';img.style.maxHeight='none';img.style.width=Math.round(img.naturalWidth*mediaZoom)+'px'}}
function initMediaUI(){
 mediaObserver=createMediaObserver();
 $('viewer-close').onclick=()=>$('image-dialog').close();$('viewer-prev').onclick=()=>changeImage(-1);$('viewer-next').onclick=()=>changeImage(1);$('viewer-in').onclick=()=>zoomImage(.5);$('viewer-out').onclick=()=>zoomImage(-.5);
 $('viewer-image').onerror=()=>{$('viewer-status').textContent=t('Image preview unavailable')};
 $('image-dialog').addEventListener('close',()=>{mediaRequest++;$('viewer-image').removeAttribute('src')});
 $('image-dialog').addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){e.preventDefault();changeImage(-1)}if(e.key==='ArrowRight'){e.preventDefault();changeImage(1)}})
}
