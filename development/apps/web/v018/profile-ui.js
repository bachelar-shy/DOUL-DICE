let extendedProfiles=false,profileDirectoryRequest=null,profileDialogGeneration=0;
const knownProfileAvatars=new Map(),profileAvatarUrls=new Map();
function rememberProfileAvatars(people){
 for(const {id,avatar_updated_at:revision} of people){
  const next=revision??null;
  if(knownProfileAvatars.get(id)===next)continue;
  knownProfileAvatars.set(id,next);
  const old=profileAvatarUrls.get(id);
  if(old?.url)URL.revokeObjectURL(old.url);
  profileAvatarUrls.delete(id);
  for(const item of document.querySelectorAll('[data-profile-avatar]')){
   if(item.dataset.profileAvatar===id)paintAvatar(item,id,item.dataset.avatarName);
  }
 }
}
function profileAvatarUrl(id,revision){
 let entry=profileAvatarUrls.get(id);
 if(entry?.revision===revision)return entry.promise;
 entry={revision};
 profileAvatarUrls.set(id,entry);
 entry.promise=(async()=>{
  try{
   const response=await fetch('/api/people/'+encodeURIComponent(id)+'/avatar',{headers:{Authorization:'Bearer '+token}});
   if(!response.ok)throw Error('Profile photo unavailable');
   const blob=await response.blob();
   if(profileAvatarUrls.get(id)!==entry)return null;
   entry.blob=blob;entry.url=URL.createObjectURL(blob);
   return entry.url;
  }catch{
   if(profileAvatarUrls.get(id)===entry)profileAvatarUrls.delete(id);
   return null;
  }
 })();
 return entry.promise;
}
function renderProfileAvatar(el,id){
 const revision=knownProfileAvatars.get(id);
 if(!revision||!token)return;
 profileAvatarUrl(id,revision).then(url=>{
  if(!url||el.dataset.profileAvatar!==id||knownProfileAvatars.get(id)!==revision)return;
  const image=document.createElement('img');
  image.className='profile-avatar-image';image.alt='';image.src=url;
  image.onerror=()=>{if(el.firstChild===image)el.textContent=initials(el.dataset.avatarName)};
  el.replaceChildren(image);
 });
}
function acceptProfileDirectory(data,epoch=organizationDirectory.starredContactWriteEpoch){
 if(Array.isArray(data.starred_contact_ids))organizationDirectory.starredContactsAvailable=true;
 if(epoch!==organizationDirectory.starredContactWriteEpoch)delete data.starred_contact_ids;
 const people=[...data.people,...(data.self?[data.self]:[])];
 const byId=new Set(people.map(p=>p.id));
 const missing=[...knownProfileAvatars.keys()].filter(id=>!byId.has(id)).map(id=>({id,avatar_updated_at:null}));
 rememberProfileAvatars([...people,...missing]);
 if(person&&data.self?.name&&data.self.name!==person.name)updateMyProfile(data.self);
 refreshOpenOrganizationContacts(data);
}
function requestProfileDirectory({revalidate=false}={}){
 if(!person)return Promise.resolve();
 const actor=person;
 const pending=profileDirectoryRequest;
 if(pending?.actor===actor){
  if(!revalidate)return pending.next??pending.promise;
  pending.next??=pending.promise.catch(()=>{}).then(()=>{if(person===actor)return requestProfileDirectory()});
  return pending.next;
 }
 const request={actor};
 const epoch=organizationDirectory.starredContactWriteEpoch;
 profileDirectoryRequest=request;
 request.promise=api('/api/directory').then(data=>{
  if(person===actor&&!request.next)acceptProfileDirectory(data,epoch);
 }).catch(error=>{
  if(person===actor&&[401,403,404].includes(error.status)){
   organizationDirectory.starredContactsAvailable=false;
   refreshOpenOrganizationContacts({departments:[],people:[],starred_contact_ids:[]});
   acceptProfileDirectory({departments:[],people:[]});
  }
  throw error;
 }).finally(()=>{if(profileDirectoryRequest===request)profileDirectoryRequest=null});
 return request.promise;
}
function refreshProfileDirectory(){
 if(!extendedProfiles||!person)return Promise.resolve();
 return requestProfileDirectory({revalidate:true}).catch(()=>{});
}
function updateMyProfile(profile){
 person.name=profile.name;
 $('user').textContent=person.name+(loginMode==='fixture'?' · '+t('Test account'):'');
 renderProfile();
}
function photoPreview(url){
 const preview=$('profile-photo-preview');
 preview.textContent=initials($('profile-name').value);
 if(!url)return;
 const img=document.createElement('img');
 img.className='profile-avatar-image';img.alt='';img.src=url;preview.replaceChildren(img);
}
function initProfileEditor(){
 const dialog=$('my-profile-dialog'),form=$('my-profile-form'),name=$('profile-name'),bio=$('profile-bio');
 const error=$('profile-error'),save=$('profile-save'),input=$('profile-photo-input'),remove=$('profile-photo-remove'),edit=$('profile-photo-edit'),choose=$('profile-photo-choose');
 const crop=$('profile-crop-dialog'),canvas=$('profile-crop-canvas'),ctx=canvas.getContext('2d'),zoom=$('profile-crop-zoom'),apply=$('profile-crop-apply'),cropError=$('profile-crop-error');
 const controls=['profile-crop-minus','profile-crop-plus','profile-crop-rotate','profile-crop-reset'].map($);
 let avatarChange,hasPhoto=false,currentPhoto=null,currentPhotoBlob=null,pendingPhotoUrl=null,loaded=false,decoding=false,saving=false,cropRequest=0,bitmap=null,rotation=0,scale=1,panX=0,panY=0,drag=null;
 const sync=()=>{
  const blocked=!loaded||saving||decoding||crop.open;
  remove.disabled=blocked||!hasPhoto;edit.disabled=choose.disabled=blocked;save.disabled=blocked;input.disabled=!loaded||saving;name.disabled=bio.disabled=!loaded||saving||crop.open;
  $('profile-cancel').disabled=$('profile-close').disabled=saving;
  apply.disabled=!bitmap||decoding;zoom.disabled=!bitmap||decoding;for(const b of controls)b.disabled=!bitmap||decoding;
  $('profile-crop-empty').hidden=!!bitmap;
 };
 function clearPendingPhoto(){if(pendingPhotoUrl)URL.revokeObjectURL(pendingPhotoUrl);pendingPhotoUrl=null;currentPhotoBlob=null;currentPhoto=null}
 function clearBitmap(){bitmap?.close();bitmap=null;ctx.clearRect(0,0,512,512);drag=null;}
 function resetTransform(){rotation=0;scale=1;panX=panY=0;zoom.value='1'}
 function draw(){
  ctx.clearRect(0,0,512,512);if(!bitmap)return;
  const swapped=rotation%2!==0,w=swapped?bitmap.height:bitmap.width,h=swapped?bitmap.width:bitmap.height,ratio=512/Math.min(w,h)*scale;
  const bx=Math.max(0,(w*ratio-512)/2),by=Math.max(0,(h*ratio-512)/2);panX=Math.max(-bx,Math.min(bx,panX));panY=Math.max(-by,Math.min(by,panY));
  ctx.save();ctx.fillStyle='#fff';ctx.fillRect(0,0,512,512);ctx.translate(256+panX,256+panY);ctx.rotate(rotation*Math.PI/2);ctx.scale(ratio,ratio);ctx.drawImage(bitmap,-bitmap.width/2,-bitmap.height/2);ctx.restore();
 }
 function setZoom(value){scale=Math.max(1,Math.min(4,Number(value)));zoom.value=String(scale);draw()}
 function closeCrop(){cropRequest++;decoding=false;clearBitmap();cropError.textContent='';if(crop.open)crop.close();sync()}
 function openCrop(){if(!crop.open){resetTransform();clearBitmap();cropError.textContent='';crop.showModal()}sync()}
 async function loadCrop(file){
  const request=++cropRequest,generation=profileDialogGeneration;decoding=true;cropError.textContent='';sync();let image;
  try{
   if(!file||!['image/png','image/jpeg'].includes(file.type)||file.size>8*1024*1024)throw Error('Choose a PNG or JPEG photo up to 8 MB');
   image=await createImageBitmap(file);if(image.width*image.height>32000000)throw Error('Photo dimensions too large');
   if(generation!==profileDialogGeneration||request!==cropRequest||!crop.open)return;
   clearBitmap();bitmap=image;image=null;resetTransform();draw();
  }catch(e){if(generation===profileDialogGeneration&&request===cropRequest&&crop.open)cropError.textContent=t(e.message==='Photo dimensions too large'||e.message==='Choose a PNG or JPEG photo up to 8 MB'?e.message:'Invalid profile photo')}
  finally{image?.close();if(request===cropRequest&&generation===profileDialogGeneration){decoding=false;sync()}}
 }
 $('my-profile-open').onclick=async()=>{
  if(!extendedProfiles||!person||dialog.open)return;
  const generation=++profileDialogGeneration;form.reset();avatarChange=undefined;error.textContent='';hasPhoto=false;clearPendingPhoto();loaded=false;decoding=false;saving=false;photoPreview(null);sync();dialog.showModal();
  try{const {profile}=await api('/api/me/profile');if(generation!==profileDialogGeneration||!dialog.open)return;name.value=profile.name;bio.value=profile.bio;rememberProfileAvatars([profile]);hasPhoto=!!profile.avatar_updated_at;const url=hasPhoto?await profileAvatarUrl(profile.id,profile.avatar_updated_at):null;if(generation!==profileDialogGeneration||!dialog.open)return;currentPhoto=url;currentPhotoBlob=profileAvatarUrls.get(profile.id)?.blob??null;photoPreview(url);loaded=true}
  catch(e){if(generation===profileDialogGeneration)error.textContent=t(e.message)}finally{if(generation===profileDialogGeneration)sync()}
 };
 edit.onclick=()=>{if(!loaded||saving)return;openCrop();if(currentPhotoBlob)void loadCrop(currentPhotoBlob)};
 choose.onclick=()=>input.click();$('profile-crop-upload').onclick=()=>input.click();
 input.onchange=()=>{const file=input.files[0];input.value='';if(!file||!dialog.open||saving)return;openCrop();void loadCrop(file)};
 zoom.oninput=()=>setZoom(zoom.value);controls[0].onclick=()=>setZoom(scale-.15);controls[1].onclick=()=>setZoom(scale+.15);controls[2].onclick=()=>{rotation=(rotation+1)%4;panX=panY=0;draw()};controls[3].onclick=()=>{resetTransform();draw()};
 canvas.onpointerdown=e=>{if(!bitmap||decoding||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,px:panX,py:panY};canvas.setPointerCapture(e.pointerId);e.preventDefault()};canvas.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;const ratio=512/canvas.getBoundingClientRect().width;panX=drag.px+(e.clientX-drag.x)*ratio;panY=drag.py+(e.clientY-drag.y)*ratio;draw()};canvas.onpointerup=canvas.onpointercancel=()=>{drag=null};canvas.onlostpointercapture=()=>{drag=null};
 canvas.onkeydown=e=>{const delta={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];if(!bitmap||!delta)return;e.preventDefault();panX+=delta[0];panY+=delta[1];draw()};
 apply.onclick=()=>{if(!bitmap||decoding||!dialog.open)return;draw();const png=canvas.toDataURL('image/png'),result=png.length<=1398100?png:canvas.toDataURL('image/jpeg',.9);avatarChange=result.slice(result.indexOf(',')+1);hasPhoto=true;clearPendingPhoto();const bytes=Uint8Array.from(atob(avatarChange),c=>c.charCodeAt(0));currentPhotoBlob=new Blob([bytes],{type:result.startsWith('data:image/png')?'image/png':'image/jpeg'});pendingPhotoUrl=URL.createObjectURL(currentPhotoBlob);currentPhoto=pendingPhotoUrl;photoPreview(currentPhoto);closeCrop()};
 $('profile-crop-close').onclick=$('profile-crop-cancel').onclick=closeCrop;crop.addEventListener('cancel',e=>{e.preventDefault();closeCrop()});crop.addEventListener('close',()=>{if(!crop.open){cropRequest++;decoding=false;clearBitmap();sync();if(dialog.open)edit.focus()}});
 remove.onclick=()=>{avatarChange=null;hasPhoto=false;clearPendingPhoto();photoPreview(null);sync()};name.oninput=()=>{if(!hasPhoto)photoPreview(null)};
 form.onsubmit=async e=>{e.preventDefault();if(!loaded||saving||decoding||crop.open)return;saving=true;error.textContent='';sync();try{const data={name:name.value,bio:bio.value};if(avatarChange!==undefined)data.avatar=avatarChange;const {profile}=await api('/api/me/profile','POST',data);rememberProfileAvatars([profile]);updateMyProfile(profile);requestSync();dialog.close()}catch(e){error.textContent=t(e.message)}finally{saving=false;sync()}};
 $('profile-cancel').onclick=$('profile-close').onclick=()=>{if(!saving&&!crop.open)dialog.close()};dialog.addEventListener('cancel',event=>{if(saving||crop.open)event.preventDefault()});dialog.addEventListener('close',()=>{profileDialogGeneration++;closeCrop();clearPendingPhoto();avatarChange=undefined;$('rail-profile').focus()});
}
