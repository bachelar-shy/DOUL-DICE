// Original small SVG strokes; no Lark assets or third-party icon bundle.
const iconPaths={
 'messenger-solid':'<path d="M3 10a7 7 0 0 1 14 0v1a7 7 0 0 1-7 7H7l-4 3v-5a7 7 0 0 1 0-6z" fill="currentColor" stroke="none"/><path d="M13 12a5 5 0 0 1 10 0v1a5 5 0 0 1-5 5h-1l-4 3v-5z" fill="#44b6bc" stroke="var(--nav)" stroke-width="1"/>',
 'contacts-solid':'<circle cx="9" cy="6.5" r="3.5" fill="currentColor" stroke="none"/><path d="M1 20v-2a8 8 0 0 1 16 0v2z" fill="currentColor" stroke="none"/><circle cx="18" cy="7" r="3" fill="currentColor" stroke="none"/><path d="M17 12a6 6 0 0 1 6 6v2h-4v-2a10 10 0 0 0-2-6z" fill="currentColor" stroke="none"/>',
 'chat-circle':'<path d="M21 11a9 9 0 0 1-9 9H3l2-5a9 9 0 1 1 16-4z"/><path d="M8 9h8M8 13h5"/>',
 'unread-chat':'<path d="M16 4a9 9 0 0 0-13 8 8 8 0 0 0 2 5l-2 4h9a9 9 0 0 0 9-9v-1"/><circle cx="19" cy="5" r="2.5" fill="currentColor" stroke="none"/>',
 'filter-collapse':'<path d="M3 5h18M3 10h8M3 15h8M3 20h18M20 10l-5 5 5 5" />',
 'filter-expand':'<path d="M3 5h18M3 10h8M3 15h8M3 20h18M15 10l5 5-5 5"/>',
 tag:'<path d="M3 6h10l7 6-7 6H3z"/><circle cx="7" cy="12" r="1.5"/>',
 archive:'<rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v13h14V8M9 12h6"/>',
 bookmark:'<path d="M6 3h12v18l-6-4-6 4z"/>',
 bell:'<path d="M5 10a7 7 0 0 1 14 0v5l2 3H3l2-3zM9 21h6"/>',

  'plus-circle':'<circle cx="12" cy="12" r="9"/><path d="M12 7v10M7 12h10"/>',
  camera:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7l2-3h4l2 3"/><circle cx="12" cy="14" r="4"/>',
  image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="2"/><path d="m4 18 5-5 3 3 4-5 5 6"/>',
  refresh:'<path d="M19 10a7 7 0 1 0-1 7M19 4v6h-6"/>',
  translate:'<path d="M3 5h11M8 3v2m-3 3c1 4 4 6 8 8m-1-8c-1 4-4 6-9 8M13 21l4-10 4 10m-6-3h4"/>',

  like:'<path d="M8 10v10H4V10zM10 10l4-7c2 0 3 1 2 4l-1 3h5a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 1h-8z" fill="currentColor" stroke="none"/>',
  thread:'<rect x="4" y="4" width="16" height="15" rx="2"/><path d="M7 9h10M7 13h7M10 19l-3 3v-3"/>',

  star:'<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3z"/>',
  flag:'<path d="M5 21V4m0 1h14l-3 5 3 5H5"/>',
  forward:'<path d="m14 5 7 6-7 6v-4h-4c-4 0-6 3-7 6 0-8 4-11 11-10z"/>',
  link:'<path d="M10 13a5 5 0 0 0 7.1 0l2.1-2.1a5 5 0 0 0-7.1-7.1l-1.2 1.2M14 11a5 5 0 0 0-7.1 0l-2.1 2.1a5 5 0 0 0 7.1 7.1l1.2-1.2"/>',
  select:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
  messages:'<path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10l-5 3v-3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M7 9h10M7 13h7"/>',
  contacts:'<circle cx="9" cy="7" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 4a3 3 0 0 1 0 6M21 20v-2a5 5 0 0 0-3-4"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  filter:'<path d="M3 5h18M6 12h12M9 19h6"/><circle cx="7" cy="5" r="1.4" fill="currentColor" stroke="none"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  more:'<circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
  'pinned-messages':'<rect x="3" y="4" width="18" height="15" rx="2"/><path d="M7 8h10M7 12h7M10 19l-3 3v-3"/><circle cx="17" cy="15" r="1.5" fill="currentColor" stroke="none"/>',
  pin:'<g transform="rotate(45 12 12)"><path d="M8 3h8l-1 2v5l3 3v2H6v-2l3-3V5z"/><path d="M12 15v6"/></g>',
  mute:'<path d="M18 8a6 6 0 0 0-11-3M6 8v5l-2 3h16l-2-3v-2M10 20h4M3 3l18 18"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="m10 2-.7 3-2 .9L4 5 2 8l2.4 2v3L2 15l2 4 3-.9 2 .9 1 3h4l.7-3 2-.9 3.3.9 2-4-2.4-2v-3L22 8l-2-3-3.3.9-2-.9L14 2z"/>',
  send:'<path d="m3 4 18 8-18 8 4-8-4-8z" fill="currentColor" stroke="none"/><path d="M7 12h10" stroke="var(--surface)" opacity=".8"/>',
  expand:'<path d="M14 4h6v6M20 4l-7 7M4 14v6h6M4 20l7-7"/>',
  collapse:'<path d="M20 4l-7 7M13 5v6h6M4 20l7-7M5 13h6v6"/>',
  reply:'<path d="m9 5-6 6 6 6v-4h5c4 0 6 2 7 6 1-8-4-11-10-11H9z"/>',
  edit:'<path d="m14 5 5 5M4 20l4-1 12-12a2 2 0 0 0-3-3L5 16l-1 4z"/>',
  copy:'<rect x="7" y="7" width="13" height="14" rx="2"/><path d="M16 3H6a3 3 0 0 0-3 3v10"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
  moon:'<path d="M20 15A9 9 0 1 1 9 3a7 7 0 0 0 11 12z"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>',
  back:'<path d="m14 6-6 6 6 6"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  read:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  smile:'<circle cx="12" cy="12" r="9"/><path d="M8 14a4 4 0 0 0 8 0M9 9h.01M15 9h.01"/>',
  logout:'<path d="M10 3H5v18h5M10 12h11m-4-4 4 4-4 4"/>',
  projects:'<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18M8 13h3M8 16h8"/>',
  workplace:'<path d="M3 8h18v12H3zM8 8V5h8v3M3 12h18M10 12v2h4v-2"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M7 14h2M12 14h2M7 17h2"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/>',
  group:'<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2 20v-2a6 6 0 0 1 12 0v2M15 15a5 5 0 0 1 7 5"/>',
  mention:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M15 9v5a2 2 0 0 0 4 0v-2"/>',
  attach:'<path d="M8 13l7-7a3 3 0 0 1 4 4L9 20a5 5 0 0 1-7-7L13 2"/><path d="m6 15 8-8"/>',
  file:'<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 13h8M8 17h6"/>',
  download:'<path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  trash:'<path d="M3 6h18M8 6V3h8v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/>',
  recall:'<path d="M4 10h11a6 6 0 0 1 0 12M9 5l-5 5 5 5"/>',
  member:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>'
};
function icon(name){
 const span=document.createElement('span');
 span.innerHTML='<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(iconPaths[name]||iconPaths.info)+'</svg>';
 return span.firstElementChild;
}
function textNode(tag,cls,value){const el=document.createElement(tag);if(cls)el.className=cls;el.textContent=value??'';return el}
function iconButton(el,name,label,withText=false){
 el.replaceChildren(icon(name));
 el.setAttribute('aria-label',t(label));el.title=t(label);el.dataset.label=label;el.dataset.icon=name;
 if(withText){const span=textNode('span','',t(label));span.dataset.i18n=label;el.append(span)}
 return el;
}
function initials(name){return Array.from(String(name||'?').trim().split(/\s+/).filter(Boolean).slice(0,2).map(w=>Array.from(w)[0]).join('').toUpperCase()).slice(0,2).join('')||'?'}
function paintAvatar(el,id,name){el.textContent=initials(name);el.dataset.tone=String(Array.from(String(id||name)).reduce((n,c)=>n+c.codePointAt(0),0)%5);el.setAttribute('aria-hidden','true');el.dataset.profileAvatar=String(id||'');el.dataset.avatarName=name||'';renderProfileAvatar(el,el.dataset.profileAvatar);return el}
function makeAvatar(id,name,cls='avatar'){const e=document.createElement('div');e.className=cls;return paintAvatar(e,id,name)}
