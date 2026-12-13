import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeAllocations,allocationTotals,lineTotal} from '../services/project-execution/fee-allocations.mjs';
const item={kind:'direct',phase_id:null,party_id:null,description:'Travel',net_minor:'15',markup_bps:1000};
test('Budget detail computes per-line half-up rounding with large minor units',()=>{
 assert.equal(lineTotal(item),17n);
 assert.equal(lineTotal({...item,net_minor:'14'}),15n);
 assert.equal(lineTotal({...item,net_minor:'90071992547409935'}),99079191802150929n);
 assert.deepEqual(allocationTotals({allocations:[item],consultants_minor:'0',direct_minor:'20'}).direct,{allocated_minor:'17',unallocated_minor:'3',lines:1});
 assert.throws(()=>allocationTotals({allocations:[item],consultants_minor:'0',direct_minor:'16'}),{status:422})
});
test('Budget rejects invalid data, duplicate normalized labels, excessive or unlinked amounts',()=>{
 for(const change of [{kind:'consultants'},{net_minor:12},{net_minor:'-2'},{net_minor:'02'},{markup_bps:-1},{markup_bps:1.2},{markup_bps:100001},{description:' '},{amount:'1'}])assert.throws(()=>normalizeAllocations([{...item,...change}]),{status:400});
 assert.throws(()=>normalizeAllocations([item,{...item,description:' TRAVEL '}]),{status:422});
 assert.throws(()=>normalizeAllocations(Array(201).fill(item)),{status:400});
 assert.equal(normalizeAllocations([{...item,net_minor:'0'}])[0].net_minor,'0');
});
