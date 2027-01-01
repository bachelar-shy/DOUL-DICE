// Read-only internal K context. Decision owner must explicitly adopt this
// typed adapter. No external AI, finance, staff, raw documents or mutations.
import {accessV8} from './v8-common.mjs';
import {uuid,ver,exact,bad,missing,conflict,one} from './v4-common.mjs';
const READY_SQL=`WITH refs AS (
 SELECT to_regclass('dice_project_execution.schema_version') AS sv,
  to_regnamespace('dice_project_execution') AS ns,
  to_regclass('dice_project_execution.phases') AS phases,
  to_regclass('dice_project_execution.plan_nodes') AS plan_nodes,
  to_regclass('dice_project_execution.issues') AS issues,
  to_regclass('dice_project_execution.issue_versions') AS issue_versions,
  to_regclass('dice_project_execution.deliverables') AS deliverables,
  to_regclass('dice_project_execution.deliverable_revisions') AS deliverable_revisions
)
SELECT COALESCE(
 refs.ns IS NOT NULL AND has_schema_privilege(refs.ns,'USAGE')
 AND refs.sv IS NOT NULL AND refs.phases IS NOT NULL AND refs.plan_nodes IS NOT NULL
 AND refs.issues IS NOT NULL AND refs.issue_versions IS NOT NULL
 AND refs.deliverables IS NOT NULL AND refs.deliverable_revisions IS NOT NULL
 AND has_table_privilege(refs.sv,'SELECT')
 AND has_table_privilege(refs.phases,'SELECT')
 AND has_table_privilege(refs.plan_nodes,'SELECT')
 AND has_table_privilege(refs.issues,'SELECT')
 AND has_table_privilege(refs.issue_versions,'SELECT')
 AND has_table_privilege(refs.deliverables,'SELECT')
 AND has_table_privilege(refs.deliverable_revisions,'SELECT')
,false) AS ready
FROM refs`;
export async function executionDecisionContextReady(db){
 try{
  if((await one(db,READY_SQL))?.ready!==true)return false;
  const row=await one(db,'SELECT array_agg(version ORDER BY version) AS versions FROM dice_project_execution.schema_version');
  return JSON.stringify(row?.versions)===JSON.stringify([1,2,3,4,5,6,7,8]);
 }catch(e){if(['42P01','3F000','42501'].includes(e.code))return false;throw e}
}
export function createExecutionDecisionContext(){
 return async(c,actor,ref)=>{
  exact(ref,['project_id','kind','object_id','revision','purpose']);
  if(ref.purpose!=='internal_review')throw bad();
  const project=uuid(ref.project_id),id=uuid(ref.object_id),revision=ver(ref.revision),p=await accessV8(c,actor,project);
  let row;
  switch(ref.kind){
   case 'phase':row=await one(c,'SELECT name AS title,state,revision FROM dice_project_execution.phases WHERE project_id=$1 AND id=$2 AND state<>\'retired\'',[p.id,id]);break;
   case 'plan_node':row=await one(c,'SELECT name AS title,state,revision FROM dice_project_execution.plan_nodes WHERE project_id=$1 AND id=$2',[p.id,id]);break;
   case 'issue':row=await one(c,'SELECT v.title,v.state,v.revision FROM dice_project_execution.issues i JOIN LATERAL(SELECT title,state,revision FROM dice_project_execution.issue_versions v WHERE v.project_id=i.project_id AND v.issue_id=i.id ORDER BY revision DESC LIMIT 1) v ON true WHERE i.project_id=$1 AND i.id=$2',[p.id,id]);break;
   case 'deliverable_revision':row=await one(c,"SELECT d.title, r.revision_no AS revision,'internal_metadata_only' AS state FROM dice_project_execution.deliverable_revisions r JOIN dice_project_execution.deliverables d ON d.project_id=r.project_id AND d.id=r.deliverable_id WHERE r.project_id=$1 AND r.id=$2 AND NOT EXISTS(SELECT 1 FROM dice_project_execution.deliverable_revisions later WHERE later.project_id=r.project_id AND later.deliverable_id=r.deliverable_id AND later.revision_no>r.revision_no)",[p.id,id]);break;
   default:throw bad()
  }
  if(!row)throw missing();if(Number(row.revision)!==revision)throw conflict();
  return {module:'execution',project_id:p.id,kind:ref.kind,object_id:id,revision,title:row.title,state:row.state,purpose:'internal_review',external_export_authorized:false,mutation_authorized:false}
 }
}
