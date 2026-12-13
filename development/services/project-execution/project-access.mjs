// Acquire the canonical project write lock before shared membership locks.
// Filter the pre-lock by active membership; it grants no authority by itself.
// The common registry remains the authoritative permission check in this transaction.
import {assertProjectAccess} from '../projects/registry.mjs';
export async function executionProjectAccess(c,project,actor,{write=false}={}){
 if(write){
  await c.query('SELECT p.id FROM dice_tasks.projects p JOIN dice_tasks.project_members m ON m.project_id=p.id JOIN public.employee_profiles e ON e.user_id=m.user_id WHERE p.id=$1 AND m.user_id=$2 AND e.enabled=1 AND p.archived_at IS NULL FOR NO KEY UPDATE OF p',[project,actor]);
 }
 return assertProjectAccess(c,project,actor,{write})
}
