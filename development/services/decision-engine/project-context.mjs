// Local project scope, independent of model transport. A category is the
// existing Tasks-native relation. No project name, roster or UUID exported
// through this helper to an external provider.
const bad=()=>Object.assign(Error('Invalid project context'),{status:400});
const denied=()=>Object.assign(Error('Project access unavailable'),{status:403});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export function normalizeProjectSelection(value){
 if(value===undefined||value===null)return value;
 if(!uuid(value))throw bad();return value.toLowerCase()
}
export function scopeDraftCategories(catalog,selection){
 if(!Array.isArray(catalog?.categories))throw bad();
 if(selection===undefined)return catalog.categories;
 if(selection!==null&&(!Array.isArray(catalog.projects)||!catalog.projects.some(p=>p.id===selection&&!p.archived_at)))throw denied();
 return catalog.categories.filter(c=>(c.project_id??null)===selection)
}
export function resolveDraftProject(categoryId,initial,current){
 if(categoryId===null)return null;
 const a=initial.find(c=>c.id===categoryId),b=current.find(c=>c.id===categoryId);
 if(!a||!b||(a.project_id??null)!==(b.project_id??null))throw denied();
 return b.project_id??null
}
