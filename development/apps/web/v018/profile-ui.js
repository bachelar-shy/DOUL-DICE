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
   entry.url=URL.createObjectURL(blob);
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
 if($('app').dataset.nav==='contacts')refreshOpenOrganizationContacts(data);
}
function refreshProfileDirectory(){
 if(!extendedProfiles||!person)return Promise.resolve();
 if(profileDirectoryRequest)return profileDirectoryRequest;
 const epoch=organizationDirectory.starredContactWriteEpoch;
 profileDirectoryRequest=api('/api/directory').then(data=>acceptProfileDirectory(data,epoch)).catch(()=>{}).finally(()=>{profileDirectoryRequest=null});
 return profileDirectoryRequest;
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
async function resizeProfilePhoto(file){
 if(!['image/png','image/jpeg'].includes(file.type)||file.size>8*1024*1024)throw Error('Choose a PNG or JPEG photo up to 8 MB');
 const img=await createImageBitmap(file);
 try{
  const size=Math.min(img.width,img.height);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=Math.min(512,size);
  canvas.getContext('2d').drawImage(img,(img.width-size)/2,(img.height-size)/2,size,size,0,0,canvas.width,canvas.height);
  const png=canvas.toDataURL('image/png');
  return png.length<=1398100?png:canvas.toDataURL('image/jpeg',0.9);
 }finally{img.close()}
}
function initProfileEditor(){
 const dialog=$('my-profile-dialog'),form=$('my-profile-form'),name=$('profile-name'),bio=$('profile-bio');
 const error=$('profile-error'),save=$('profile-save'),input=$('profile-photo-input'),remove=$('profile-photo-remove');
 let avatarChange,hasPhoto=false,loaded=false,decoding=0,saving=false;
 const sync=()=>{
  remove.disabled=!loaded||!hasPhoto||decoding>0||saving;
  save.disabled=!loaded||decoding>0||saving;
  input.disabled=!loaded||saving;
  name.disabled=bio.disabled=!loaded||saving;
 };
 $('my-profile-open').onclick=async()=>{
  if(!extendedProfiles||!person||dialog.open)return;
  const generation=++profileDialogGeneration;
  form.reset();avatarChange=undefined;error.textContent='';hasPhoto=false;loaded=false;decoding=0;saving=false;
  photoPreview(null);sync();dialog.showModal();
  try{
   const {profile}=await api('/api/me/profile');
   if(generation!==profileDialogGeneration)return;
   name.value=profile.name;bio.value=profile.bio;
   rememberProfileAvatars([profile]);hasPhoto=!!profile.avatar_updated_at;
   const url=hasPhoto?await profileAvatarUrl(profile.id,profile.avatar_updated_at):null;
   if(generation!==profileDialogGeneration)return;
   photoPreview(url);loaded=true;
  }catch(e){
   if(generation===profileDialogGeneration)error.textContent=t(e.message);
  }finally{if(generation===profileDialogGeneration){decoding=0;sync()}}
 };
 input.onchange=async()=>{
  const file=input.files[0],generation=profileDialogGeneration;
  if(!file)return;
  const selection=++decoding;
  error.textContent='';sync();
  try{
   const preview=await resizeProfilePhoto(file);
   if(generation!==profileDialogGeneration||selection!==decoding)return;
   avatarChange=preview.slice(preview.indexOf(',')+1);hasPhoto=true;photoPreview(preview);
  }catch(e){if(generation===profileDialogGeneration&&selection===decoding)error.textContent=t(e.message||'Invalid profile photo')}
  finally{if(generation===profileDialogGeneration&&selection===decoding){decoding=0;input.value='';sync()}}
 };
 remove.onclick=()=>{avatarChange=null;hasPhoto=false;photoPreview(null);sync()};
 name.oninput=()=>{if(!hasPhoto)photoPreview(null)};
 form.onsubmit=async e=>{
  e.preventDefault();
  if(!loaded||saving||decoding)return;
  saving=true;error.textContent='';sync();
  try{
   const data={name:name.value,bio:bio.value};
   if(avatarChange!==undefined)data.avatar=avatarChange;
   const {profile}=await api('/api/me/profile','POST',data);
   rememberProfileAvatars([profile]);updateMyProfile(profile);requestSync();dialog.close();
  }catch(e){error.textContent=t(e.message)}
  finally{saving=false;sync()}
 };
 $('profile-cancel').onclick=()=>{if(!saving)dialog.close()};
 dialog.addEventListener('cancel',event=>{if(saving)event.preventDefault()});
 dialog.addEventListener('close',()=>{profileDialogGeneration++;$('rail-profile').focus()});
}

