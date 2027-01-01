const mediaURLs=new Map(),mediaPending=new Map();let mediaGallery=[],mediaIndex=0,mediaZoom=null,mediaRequest=0,mediaScopeSerial=0,mediaPageStart=0,mediaPageTotal=0,mediaHasBefore=false,mediaHasAfter=false,mediaBounded=false,mediaNavSerial=0;
const mediaZoomLevels=[.05,.075,.1,.15,.2,.25,.33,.5,.67,.8,1,1.25,1.5,2,2.5,3,4];
const mediaZoomLabels={
 en:['Actual size (100%)','Fit to window','Zoom level'],
 ko:['원본 크기 (100%)','창에 맞춤','확대/축소 수준'],
 vi:['Kích thước gốc (100%)','Vừa cửa sổ','Mức thu phóng']
};
function imageCandidate(a){return ['image/png','image/jpeg'].includes(a.mime)}
function releaseMedia(){mediaRequest++;mediaScopeSerial++;mediaNavSerial++;for(const u of mediaURLs.values())URL.revokeObjectURL(u);mediaURLs.clear();mediaPending.clear();mediaObserver?.disconnect();mediaGallery=[];mediaIndex=0;mediaBounded=false;mediaHasBefore=mediaHasAfter=false;if($('image-dialog').open)$('image-dialog').close();resetImageViewer()}
function mediaKey(id,part){return id+':'+part}
function mediaEntryCurrent(id){return mediaBounded?mediaGallery.some(x=>x.id===id):availableItem(id)}
function evictMessageMedia(id){const current=$('image-dialog').open?mediaGallery[mediaIndex]:null,keep=current?.id===id?mediaKey(id,current.a.part||0):null;for(const [k,u] of mediaURLs)if(k.startsWith(id+':')&&k!==keep){URL.revokeObjectURL(u);mediaURLs.delete(k)}}
function removeMessageMedia(id){for(const [k,u] of mediaURLs)if(k.startsWith(id+':')){URL.revokeObjectURL(u);mediaURLs.delete(k)}if($('image-dialog').open&&mediaEntryCurrent(id)){mediaScopeSerial++;mediaRequest++;mediaNavSerial++;$('image-dialog').close()}}
function mediaIdentity(){const identity=typeof windowIdentity==='function'?windowIdentity():null;return {scope:mediaScopeSerial,room,generation,actor:person?.id,session:identity?.sessionId,epoch:identity?.epoch,accessToken:token}}
function mediaIdentityCurrent(s){const i=typeof windowIdentity==='function'?windowIdentity():null;return !!s&&s.scope===mediaScopeSerial&&s.room===room&&s.generation===generation&&s.actor===person?.id&&s.session===i?.sessionId&&s.epoch===i?.epoch&&s.accessToken===token}
function invalidateMediaScope(){const observing=!!mediaObserver;releaseMedia();if(observing)mediaObserver=createMediaObserver()}
function closeStaleMediaScope(identity){if(!identity||mediaIdentityCurrent(identity))return false;invalidateMediaScope();return true}
function boundedMediaEnabled(){return typeof boundedEntryEnabled==='function'&&boundedEntryEnabled()&&!!windowVisit}
function galleryItems(data){return (data.items||[]).map(x=>({id:x.id,seq:x.seq,a:x.a}))}
async function galleryPage(mode,anchor,identity){
 const query=new URLSearchParams({mode,anchor_id:anchor.id,anchor_part:String(anchor.a.part||0),limit:'30',membership_epoch:identity.epoch});
 const response=await fetch('/api/rooms/'+encodeURIComponent(identity.room)+'/messages/gallery?'+query,{headers:{Authorization:'Bearer '+identity.accessToken}});
 let data;try{data=await response.json()}catch{throw Error('Image gallery unavailable')}
 if(!response.ok){const error=Error(data.error||'Image gallery unavailable');error.status=response.status;throw error}
 if(!mediaIdentityCurrent(identity))throw Error('Image gallery unavailable');
 return data
}
async function imageURL(id,a,allowNonresident=false,identity=null){
 const key=mediaKey(id,a.part||0),g=generation,r=room,actor=person?.id,accessToken=token;
 if(!allowNonresident&&!availableItem(id))throw Error('Attachment unavailable');
 if(allowNonresident&&!mediaIdentityCurrent(identity))throw Error('Attachment unavailable');
 if(mediaURLs.has(key))return mediaURLs.get(key);
 if(mediaPending.has(key))return mediaPending.get(key);
 const promise=(async()=>{
  const res=await fetch(messagePath(id,'attachment',r)+'?preview=1&part='+(a.part||0),{headers:{Authorization:'Bearer '+accessToken}});
  if(!res.ok||!['image/png','image/jpeg'].includes(res.headers.get('content-type'))){const error=Error('Image preview unavailable');error.status=res.status;throw error}
  const blob=await res.blob();if(blob.size>5*1024*1024||g!==generation||r!==room||actor!==person?.id||accessToken!==token||allowNonresident&&!mediaIdentityCurrent(identity)||!allowNonresident&&!availableItem(id))throw Error('Attachment unavailable');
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
function buildGallery(){return [...rendered.values()].flatMap(item=>availableItem(item.m.id)?(item.m.attachments||[]).filter(imageCandidate).map(a=>({id:item.m.id,seq:item.m.seq,a})):[])}
function resetImageViewer(){
 mediaZoom=null;
 const img=$('viewer-image');
 img.hidden=true;
 img.removeAttribute('src');
 img.style.removeProperty('width');
 $('viewer-stage').scrollTo(0,0);
 $('viewer-status').textContent='';
 renderViewerZoom();
}
async function viewGallery(){
 const index=mediaIndex,n=++mediaRequest,viewer=mediaNavSerial,entry=mediaGallery[index];if(!entry)return;
 const ownsViewer=()=>n===mediaRequest&&viewer===mediaNavSerial&&$('image-dialog').open;
 resetImageViewer();
 $('viewer-name').textContent=entry.a.filename;
 const absolute=mediaPageStart+index+1,total=mediaBounded?mediaPageTotal:mediaGallery.length;
 $('viewer-counter').textContent=absolute+' / '+total;$('viewer-prev').disabled=index===0&&!mediaHasBefore;$('viewer-next').disabled=index===mediaGallery.length-1&&!mediaHasAfter;$('viewer-status').textContent=t('Loading image…');
 const img=$('viewer-image'),identity=mediaBounded?mediaIdentity():null;
 try{
  const url=await imageURL(entry.id,entry.a,mediaBounded,identity);
  if(!ownsViewer())return;
  if(mediaBounded&&closeStaleMediaScope(identity))return;
  img.src=url;
  await img.decode().catch(()=>{throw Error('Image preview unavailable')});
  if(!ownsViewer())return;
  if(mediaBounded&&closeStaleMediaScope(identity))return;
  $('viewer-status').textContent='';
  img.hidden=false;
  renderViewerZoom();
 }catch(e){if(!ownsViewer())return;if(mediaBounded&&(closeStaleMediaScope(identity)||[401,403,404,409].includes(e.status))){if(e.status)invalidateMediaScope();return}if(ownsViewer())$('viewer-status').textContent=t(e.message)}
}
async function openImageViewer(id,part){
 if(boundedMediaEnabled()){
  const item=availableItem(id),a=item?.m.attachments?.find(x=>(x.part||0)===part&&imageCandidate(x));if(!item||!a)return;
  const identity=mediaIdentity(),serial=++mediaNavSerial;mediaBounded=true;mediaGallery=[{id,seq:item.m.seq,a}];mediaIndex=0;mediaPageStart=0;mediaPageTotal=0;mediaHasBefore=mediaHasAfter=false;
  if(!$('image-dialog').open)$('image-dialog').showModal();resetImageViewer();$('viewer-name').textContent=a.filename;$('viewer-status').textContent=t('Loading image…');$('viewer-prev').disabled=true;$('viewer-next').disabled=true;
  try{
   const data=await galleryPage('around',mediaGallery[0],identity);if(serial!==mediaNavSerial||!$('image-dialog').open)return;if(closeStaleMediaScope(identity))return;
   const items=galleryItems(data),index=items.findIndex(x=>x.id===id&&(x.a.part||0)===part);if(index<0)throw Error('Image unavailable');
   mediaGallery=items;mediaIndex=index;mediaPageStart=data.start_index;mediaPageTotal=data.total;mediaHasBefore=data.has_before;mediaHasAfter=data.has_after;viewGallery()
  }catch(e){if(serial!==mediaNavSerial||!$('image-dialog').open)return;if(closeStaleMediaScope(identity))return;if([401,403,404,409].includes(e.status)){invalidateMediaScope();return}if(serial===mediaNavSerial&&$('image-dialog').open){$('viewer-status').textContent=t(e.message);$('viewer-prev').disabled=true;$('viewer-next').disabled=true}}
  return
 }
 mediaBounded=false;mediaPageStart=0;mediaPageTotal=0;mediaHasBefore=mediaHasAfter=false;mediaGallery=buildGallery();mediaIndex=mediaGallery.findIndex(x=>x.id===id&&(x.a.part||0)===part);if(mediaIndex<0)return;
 if(!$('image-dialog').open)$('image-dialog').showModal();viewGallery()
}
async function changeImage(step){
 const n=mediaIndex+step;if(n>=0&&n<mediaGallery.length){mediaIndex=n;viewGallery();return}
 if(!mediaBounded||!$('image-dialog').open||step!==-1&&!mediaHasAfter||step!==1&&!mediaHasBefore)return;
 const identity=mediaIdentity(),serial=++mediaNavSerial,current=mediaGallery[mediaIndex];$('viewer-prev').disabled=true;$('viewer-next').disabled=true;$('viewer-status').textContent=t('Loading image…');
 try{
  const data=await galleryPage(step<0?'before':'after',current,identity);if(serial!==mediaNavSerial||!$('image-dialog').open)return;if(closeStaleMediaScope(identity))return;
  const items=galleryItems(data);if(!items.length){if(step<0)mediaHasBefore=false;else mediaHasAfter=false;viewGallery();return}
  mediaGallery=items;mediaPageStart=data.start_index;mediaPageTotal=data.total;mediaHasBefore=data.has_before;mediaHasAfter=data.has_after;mediaIndex=step<0?items.length-1:0;viewGallery()
 }catch(e){if(serial!==mediaNavSerial||!$('image-dialog').open)return;if(closeStaleMediaScope(identity))return;if([401,403,404,409].includes(e.status)){invalidateMediaScope();return}if(serial===mediaNavSerial&&$('image-dialog').open){$('viewer-status').textContent=t(e.message);$('viewer-prev').disabled=true;$('viewer-next').disabled=true}}
}
function viewerZoomOptions(){
 const img=$('viewer-image'),stage=$('viewer-stage');
 if(img.hidden||!stage.offsetWidth||!stage.offsetHeight)return null;
 const pad=getComputedStyle(img.parentElement);
 // Measure the full stage so scrollbars from a manual zoom cannot reduce the fit size.
 const width=stage.offsetWidth-parseFloat(pad.paddingLeft)-parseFloat(pad.paddingRight);
 const height=stage.offsetHeight-parseFloat(pad.paddingTop)-parseFloat(pad.paddingBottom);
 const fit=Math.min(1,Math.max(1,width)/img.naturalWidth,Math.max(1,height)/img.naturalHeight);
 if(mediaZoom!==null&&mediaZoom<fit)mediaZoom=null;
 const scale=mediaZoom??fit;
 // Skip stops close to fit so a zoom click gives a visible change in size.
 const levels=mediaZoomLevels.filter(level=>level>=fit*1.15);
 return {scale,in:levels.find(level=>level>scale),out:levels.findLast(level=>level<scale)??null};
}
function renderViewerZoom(){
 const zoom=viewerZoomOptions();
 if(zoom)$('viewer-image').style.width=($('viewer-image').naturalWidth*zoom.scale)+'px';
 $('viewer-in').disabled=zoom?.in===undefined;
 $('viewer-out').disabled=!zoom||mediaZoom===null;
 $('viewer-native').disabled=!zoom||zoom.scale===1;
 $('viewer-fit').disabled=!zoom||mediaZoom===null;
 $('viewer-zoom').value=zoom?new Intl.NumberFormat(uiLanguage(),{style:'percent',maximumFractionDigits:1}).format(zoom.scale):'—';
}
function setViewerZoom(scale){
 const stage=$('viewer-stage'),img=$('viewer-image');
 const viewport=stage.getBoundingClientRect(),before=img.getBoundingClientRect();
 const x=(viewport.left+stage.clientWidth/2-before.left)/before.width;
 const y=(viewport.top+stage.clientHeight/2-before.top)/before.height;
 mediaZoom=scale;
 renderViewerZoom();
 const after=img.getBoundingClientRect();
 stage.scrollBy(after.left+after.width*x-viewport.left-stage.clientWidth/2,
  after.top+after.height*y-viewport.top-stage.clientHeight/2);
}
function updateMediaZoomLabels(){
 const [native,fit,level]=mediaZoomLabels[uiLanguage()];
 $('viewer-native').setAttribute('aria-label',native);
 $('viewer-native').title=native;
 $('viewer-fit').textContent=fit;
 $('viewer-zoom').setAttribute('aria-label',level);
 renderViewerZoom();
}
function initMediaUI(){
 mediaObserver=createMediaObserver();
 const stage=$('viewer-stage'),img=$('viewer-image'),canvas=document.createElement('div');
 canvas.className='viewer-canvas';
 canvas.append(img,$('viewer-status'));
 stage.append(canvas);
 img.draggable=false;
 const level=document.createElement('output');level.id='viewer-zoom';
 const native=document.createElement('button');native.id='viewer-native';native.type='button';native.textContent='100%';
 const fit=document.createElement('button');fit.id='viewer-fit';fit.type='button';
 $('viewer-in').before(level);
 $('viewer-next').before(native,fit);
 resetImageViewer();
 updateMediaZoomLabels();
 document.addEventListener('dice-language-change',updateMediaZoomLabels);
 new ResizeObserver(renderViewerZoom).observe(stage);
 $('viewer-close').onclick=()=>$('image-dialog').close();$('viewer-prev').onclick=()=>changeImage(-1);$('viewer-next').onclick=()=>changeImage(1);
 $('viewer-in').onclick=()=>setViewerZoom(viewerZoomOptions().in);
 $('viewer-out').onclick=()=>setViewerZoom(viewerZoomOptions().out);
 native.onclick=()=>setViewerZoom(1);
 fit.onclick=()=>setViewerZoom(null);
 $('image-dialog').addEventListener('close',()=>{if(!$('image-dialog').open){mediaRequest++;mediaScopeSerial++;mediaNavSerial++;mediaGallery=[];mediaIndex=0;mediaBounded=false;mediaHasBefore=mediaHasAfter=false;resetImageViewer()}});
 $('image-dialog').addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){e.preventDefault();changeImage(-1)}if(e.key==='ArrowRight'){e.preventDefault();changeImage(1)}})
}
