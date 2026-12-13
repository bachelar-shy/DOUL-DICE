import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeFixtureAttachments as normalize} from '../services/mail/attachments.mjs';
const sample={name:'fixture.txt',mediaType:'text/plain',base64:'YWJj'};
test('valid bounded fixture attachment',()=>{const [a]=normalize([sample]);assert.equal(a.size,3);assert.equal(a.sha256,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')});
test('unsafe filenames and invalid encodings fail closed',()=>{for(const name of ['../x','a\\b','.','\u202Eevil.txt',''])assert.throws(()=>normalize([{...sample,name}]));for(const base64 of ['YQ','YQ==x','Yh==',''])assert.throws(()=>normalize([{...sample,base64}]))});
test('limits and unsupported content types',()=>{assert.throws(()=>normalize(Array(11).fill(sample)));assert.throws(()=>normalize([{...sample,mediaType:'text/html'}]));assert.throws(()=>normalize([{...sample,base64:Buffer.alloc(1048577).toString('base64')}]))});
