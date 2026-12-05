import {imageInfo} from './image-preview.mjs';

export const maxAvatarBytes=1024*1024;
const fail=(status,message)=>Object.assign(new Error(message),{status});
const cleanText=value=>typeof value==='string'?value.normalize('NFC').trim():null;

export function createProfiles(db,rooms){
  db.exec(`CREATE TABLE IF NOT EXISTS personal_profiles(
    user_id TEXT PRIMARY KEY REFERENCES users(id),
    bio TEXT NOT NULL DEFAULT '',
    avatar BLOB,
    avatar_type TEXT,
    avatar_updated_at INTEGER NOT NULL DEFAULT 0
  )`);

  const record=db.prepare(`
    SELECT u.id,u.name,COALESCE(p.bio,'') AS bio,e.department_id,COALESCE(e.job_title,'') AS job_title,
      CASE WHEN p.avatar IS NOT NULL THEN p.avatar_updated_at END AS avatar_updated_at
    FROM users u LEFT JOIN employee_profiles e ON e.user_id=u.id
    LEFT JOIN personal_profiles p ON p.user_id=u.id
    WHERE u.id=? AND COALESCE(e.enabled,1)=1
  `);
  const departments=db.prepare('SELECT id,name,parent_id FROM departments ORDER BY name,id');
  const photo=db.prepare('SELECT avatar,avatar_type FROM personal_profiles WHERE user_id=?');
  const ensure=db.prepare('INSERT OR IGNORE INTO personal_profiles(user_id) VALUES(?)');
  const saveAvatar=db.prepare(`UPDATE personal_profiles SET avatar=?,avatar_type=?,
    avatar_updated_at=MAX(avatar_updated_at+1,?) WHERE user_id=?`);
  const saveBio=db.prepare('UPDATE personal_profiles SET bio=? WHERE user_id=?');
  const saveName=db.prepare('UPDATE users SET name=? WHERE id=?');

  function directory(id){
    return {self:record.get(id),departments:departments.all(),people:rooms.people(id,-1).map(p=>record.get(p.id)).filter(Boolean)};
  }
  function validateAvatar(encoded){
    if(typeof encoded!=='string'||encoded.length>Math.ceil(maxAvatarBytes/3)*4||
       encoded.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw fail(400,'Invalid profile photo');
    const bytes=Buffer.from(encoded,'base64');
    if(bytes.length>maxAvatarBytes||bytes.toString('base64')!==encoded)throw fail(400,'Invalid profile photo');
    const image=imageInfo(bytes);
    if(!image||image.width>2048||image.height>2048)throw fail(400,'Use a PNG or JPEG profile photo');
    return {bytes,type:image.mime};
  }
  function save(id,data){
    if(Object.keys(data).some(key=>!['name','bio','avatar'].includes(key)))throw fail(400,'Invalid profile fields');
    const name=cleanText(data.name),bio=cleanText(data.bio);
    if(!name||Array.from(name).length>80||/[\u0000-\u001f\u007f]/.test(name)||
       bio===null||Array.from(bio).length>280||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(bio))throw fail(400,'Invalid profile fields');
    const old=record.get(id);
    if(!old)throw fail(404,'Profile unavailable');
    const changePhoto=Object.hasOwn(data,'avatar');
    const image=changePhoto&&data.avatar!==null?validateAvatar(data.avatar):null;
    if(old.name===name&&old.bio===bio&&!image&&(!changePhoto||old.avatar_updated_at===null))return {profile:old,changed:false};
    ensure.run(id);saveName.run(name,id);saveBio.run(bio,id);
    if(changePhoto)saveAvatar.run(image?.bytes??null,image?.type??null,Date.now(),id);
    return {profile:record.get(id),changed:true};
  }
  function avatar(viewer,id,res){
    if(!record.get(id)||viewer!==id&&!rooms.people(viewer,-1).some(p=>p.id===id))throw fail(404,'Profile photo unavailable');
    const row=photo.get(id);
    if(!row?.avatar)throw fail(404,'Profile photo unavailable');
    res.writeHead(200,{'Content-Type':row.avatar_type,'Content-Length':row.avatar.length,'Cache-Control':'private, no-store',
      'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"});
    res.end(Buffer.from(row.avatar));
  }
  return {directory,get:record.get.bind(record),save,avatar};
}

