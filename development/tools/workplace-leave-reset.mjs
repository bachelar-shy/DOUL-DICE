import { readPrivateReleaseFile } from '../services/private-release-files.mjs';
import { initializeApprovedLeaveTestReset,openLeaveCheckpoint } from '../leave/src/checkpoint-store.mjs';
import { resetDigest,validateTestReset } from '../leave/src/reset-approval.mjs';

const [action,approvalPath,approvalSha,configPath,extra]=process.argv.slice(2);
if(!['verify','initialize'].includes(action)||!approvalPath||!configPath||!approvalSha||extra)
  throw Error('Expected verify or initialize, owner approval file, its SHA-256 and private Workplace configuration');
const approvalBytes=readPrivateReleaseFile(approvalPath,65536);
const configBytes=readPrivateReleaseFile(configPath,65536);
if(action==='verify'){
  if(resetDigest(approvalBytes)!==approvalSha)throw Error('Leave reset approval digest differs');
  const approval=JSON.parse(approvalBytes);
  validateTestReset(approval,configBytes);
  console.log(JSON.stringify({status:'approved',approvalId:approval.approvalId}));
}else{
  const config=initializeApprovedLeaveTestReset(approvalBytes,approvalSha,configBytes);
  const store=openLeaveCheckpoint(config.checkpointPath,config,{readOnly:true});
  try{console.log(JSON.stringify(store.status()));}finally{store.close();}
}
