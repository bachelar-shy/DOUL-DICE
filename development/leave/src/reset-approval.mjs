import { createHash } from 'node:crypto';
import { isAbsolute, resolve, sep } from 'node:path';
import { parseWorkplaceTestConfig } from './test-config.mjs';

export const testResetKind='owner-approved-test-reset';
export const testTenant='dice-test-8444';
export const testLeaveRoute='/api/workplace/leave';
const hash=/^[0-9a-f]{64}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const canonical=path=>typeof path==='string'&&isAbsolute(path)&&resolve(path)===path;
export const resetDigest=bytes=>createHash('sha256').update(bytes).digest('hex');
export function validateTestReset(approval,configBytes,{now=Date.now()}={}){
  if(approval?.kind!==testResetKind||approval.tenant!==testTenant||approval.route!==testLeaveRoute||
     approval.port!==8444||approval.generation!==6||!uuid.test(approval.approvalId??'')||
     !hash.test(approval.runtimeSha256??'')||!hash.test(approval.workplaceConfigSha256??'')||
     !canonical(approval.legacyApp)||!approval.legacyApp.endsWith(sep+'app')||
     !canonical(approval.checkpointPath)||!approval.checkpointPath.endsWith(sep+'workplace-test-8444'+sep+'leave-test-8444.sqlite')||
     !Number.isSafeInteger(approval.issuedAt)||!Number.isSafeInteger(approval.expiresAt)||
     approval.issuedAt>now||approval.expiresAt<=now||approval.expiresAt-approval.issuedAt>4*60*60*1000)
    throw Error('Invalid, expired or out-of-scope Leave test reset approval');
  if(resetDigest(configBytes)!==approval.workplaceConfigSha256)throw Error('Approved Workplace configuration differs');
  const config=JSON.parse(configBytes);
  if(config.checkpointPath!==approval.checkpointPath||!Array.isArray(config.hosts)||config.hosts.length!==2||
     !Array.isArray(approval.hosts)||JSON.stringify(config.hosts)!==JSON.stringify(approval.hosts))
    throw Error('Approved Leave checkpoint or test hosts differ');
  parseWorkplaceTestConfig(config);
  return config;
}
