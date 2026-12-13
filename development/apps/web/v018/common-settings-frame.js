// Shared continuous settings navigation. Section implementations remain owned
// by their modules; scrolling does not reload their forms or change their data.
window.diceBindSettingsFrame=function({dialog,nav,content,panels,tabs,mark,onActivate}){
 const keys=Object.keys(panels);
 let active=null,raf=0;
 function select(key,{scroll=false,focus=false}={}){
  if(!keys.includes(key))key='general';
  if(active!==key){
   active=key;mark(key);
   const b=tabs[key],n=nav.getBoundingClientRect(),r=b.getBoundingClientRect();
   if(r.top<n.top)nav.scrollTop+=r.top-n.top;
   else if(r.bottom>n.bottom)nav.scrollTop+=r.bottom-n.bottom;
  }
  if(scroll)content.scrollTop=panels[key].offsetTop;
  if(focus)tabs[key].focus({preventScroll:true});
  return key
 }
 function sync(){
  raf=0;if(!dialog.open)return;
  const top=content.scrollTop+24;
  let key=keys[0];
  for(const k of keys){if(panels[k].offsetTop<=top)key=k;else break}
  select(key)
 }
 content.addEventListener('scroll',()=>{if(!raf)raf=requestAnimationFrame(sync)},{passive:true});
 nav.addEventListener('keydown',e=>{
  if(!e.target.closest('[role=tab]'))return;
  let i=keys.indexOf(active);
  if(e.key==='ArrowDown')i=(i+1)%keys.length;
  else if(e.key==='ArrowUp')i=(i+keys.length-1)%keys.length;
  else if(e.key==='Home')i=0;
  else if(e.key==='End')i=keys.length-1;
  else return;
  e.preventDefault();const key=keys[i];onActivate(key);select(key,{focus:true});
 });
 return Object.freeze({select,get active(){return active}})
};
