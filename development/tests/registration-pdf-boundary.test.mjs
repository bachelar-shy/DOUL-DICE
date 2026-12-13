import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {contractSource,extractRegistration} from '../services/project-execution/contract-intake.mjs';

function registrationPDF(size){
 const commands='BT /F1 12 Tf 48 760 Td (Project Name: Test Studio) Tj 0 -20 Td (Project Code: REG-PDF) Tj 0 -20 Td (Commencement Date: 2028-02-29) Tj 0 -20 Td (Fee: VND 1000000) Tj ET';
 const objects=[
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  '<< /Length '+commands.length+' >>\nstream\n'+commands+'\nendstream'
 ];
 let pdf='%PDF-1.4\n';
 const offsets=[];
 for(const [i,obj] of objects.entries()){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'}
 const tail='trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n';
 const table='xref\n0 6\n0000000000 65535 f \n'+offsets.map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+tail;
 const start=size-table.length-('0000000\n%%EOF\n').length;
 const bytes=Buffer.from(pdf.padEnd(start,' ')+table+start+'\n%%EOF\n');
 assert.equal(bytes.length,size);
 return {format:'pdf',name:'Bounded registration fixture.pdf',base64:bytes.toString('base64')};
}
const hasExtractor=['/opt/homebrew/bin/pdftotext','/usr/local/bin/pdftotext','/usr/bin/pdftotext'].some(existsSync);
test('exact 2 MiB registration PDF proposes metadata only and requires review',{skip:!hasExtractor},async()=>{
 const result=extractRegistration(await contractSource(registrationPDF(2*1024*1024)));
 assert.equal(result.requires_review,true);
 assert.deepEqual(result.candidates.map(c=>[c.field,c.value]),[['name','Test Studio'],['code','REG-PDF'],['start_date','2028-02-29']]);
});
test('intake rejects oversized and non-PDF files before extraction',async()=>{
 await assert.rejects(contractSource(registrationPDF(2*1024*1024+1)),{status:400});
 await assert.rejects(contractSource({name:'Not a contract.pdf',format:'pdf',base64:Buffer.from('Project Name: synthetic').toString('base64')}),{status:400});
});
