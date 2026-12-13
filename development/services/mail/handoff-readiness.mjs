// Cross-module handoffs must be backed by their migrated, writable audit store.
// Check as the current runtime role, never through a privileged alternate pool.
const stores=new Set(['dice_mail.task_handoffs','dice_mail.calendar_handoffs']);
export async function mailHandoffStoreReady(client,store){
 if(!stores.has(store))throw TypeError('Unknown Mail handoff store');
 try{
  const {rows:[r]}=await client.query(`SELECT COALESCE(
   has_schema_privilege(current_user,to_regnamespace('dice_mail'),'USAGE')
   AND has_table_privilege(current_user,to_regclass($1),'SELECT')
   AND has_table_privilege(current_user,to_regclass($1),'INSERT'),false) AS ok`,[store]);
  return r?.ok===true;
 }catch(e){
  if(['42501','42P01','3F000'].includes(e.code))return false;
  throw e;
 }
}
