import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMboxArchive} from '../services/mail/mbox-import.mjs';
const archive=(id,extra='',body='>From quoted line')=>['From sender@example.test Sun Dec  6 12:00:00 2026','From: sender@example.test','To: owner@example.test','Date: Sun, 06 Dec 2026 12:00:00 +0700','Message-ID: <'+id+'@example.test>','Subject: Fixture','Content-Type: text/plain; charset=UTF-8',...(extra?[extra]:[]),'',body,''].join('\n');
test('plain mboxrd import has stable identity, archive-only and initial-sync semantics',()=>{
 const a=parseMboxArchive(archive('one'))[0],b=parseMboxArchive(archive('one','','Different body'))[0];
 assert.equal(a.remoteMessageId,b.remoteMessageId);assert.equal(a.folder,'archive');assert.equal(a.initialSync,true);assert.match(a.bodyText,/^From quoted line/);assert.equal(a.receivedAt,'2026-12-06T05:00:00.000Z')
});
test('mail archive rejects duplicate IDs, ambiguous separators, duplicate headers and unsupported MIME',()=>{
 assert.throws(()=>parseMboxArchive(archive('one')+archive('one')));
 assert.throws(()=>parseMboxArchive(archive('one','','From unescaped')));
 assert.throws(()=>parseMboxArchive(archive('one','Subject: Duplicate')));
 assert.throws(()=>parseMboxArchive(archive('one').replace('text/plain','text/html')));
});
