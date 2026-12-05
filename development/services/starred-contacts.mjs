const fail=(status,message)=>Object.assign(new Error(message),{status});

export function createStarredContacts(db,rooms){
  db.exec(`CREATE TABLE IF NOT EXISTS personal_starred_contacts(
    owner_id TEXT NOT NULL REFERENCES users(id),
    contact_id TEXT NOT NULL REFERENCES users(id),
    PRIMARY KEY(owner_id,contact_id),
    CHECK(owner_id<>contact_id)
  )`);

  const select=db.prepare('SELECT contact_id FROM personal_starred_contacts WHERE owner_id=? ORDER BY contact_id');
  const insert=db.prepare('INSERT OR IGNORE INTO personal_starred_contacts(owner_id,contact_id) VALUES(?,?)');
  const remove=db.prepare('DELETE FROM personal_starred_contacts WHERE owner_id=? AND contact_id=?');
  const visibleContacts=owner=>new Set(rooms.people(owner,-1).map(({id})=>id));

  function list(owner,visible=visibleContacts(owner)){
    return select.all(owner).map(({contact_id})=>contact_id).filter(id=>visible.has(id));
  }
  function set(owner,data){
    if(Object.keys(data).some(key=>key!=='user_id'&&key!=='starred')||
       typeof data.starred!=='boolean'||typeof data.user_id!=='string'||
       !/^[a-z][a-z0-9_-]{2,39}$/.test(data.user_id)||data.user_id===owner){
      throw fail(400,'Invalid starred contact');
    }
    const visible=visibleContacts(owner);
    if(!visible.has(data.user_id))throw fail(404,'Contact unavailable');
    const result=(data.starred?insert:remove).run(owner,data.user_id);
    return {starred_contact_ids:list(owner,visible),changed:result.changes!==0};
  }
  return {list,set};
}
