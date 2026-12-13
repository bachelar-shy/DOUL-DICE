import test from 'node:test';
import assert from 'node:assert/strict';
import {replyDraftContent as content} from '../services/mail/reply-envelope.mjs';
const input={kind:'reply_all',subject:'Fixture',sender:'sender@example.test',bodyText:'Plain text',receivedAt:'2026-12-06T02:00:00Z',recipients:[{kind:'to',address:'owner@example.test'},{kind:'to',address:'sender@example.test'},{kind:'cc',address:'cc@example.test'},{kind:'bcc',address:'hidden@example.test'}],ownAddresses:['OWNER@example.test'],folder:'inbox'};
test('reply all excludes sender aliases, duplicates and Bcc',()=>{const x=content(input);assert.deepEqual(x.envelope,{to:['sender@example.test'],cc:['cc@example.test'],bcc:[],subject:'Re: Fixture'});assert.ok(!JSON.stringify(x).includes('hidden@example.test'))});
test('reply only sender; forward no recipient',()=>{assert.deepEqual(content({...input,kind:'reply'}).envelope.cc,[]);assert.deepEqual(content({...input,kind:'forward'}).envelope.to,[])});
test('no self reply or outgoing inference',()=>{assert.throws(()=>content({...input,folder:'sent'}));assert.throws(()=>content({...input,sender:'owner@example.test'}))});
test('subject CRLF sanitized and prefix preserved',()=>{assert.equal(content({...input,subject:'Re: Line\nNext'}).envelope.subject,'Re: Line Next')});

test('reply and forward keep complete Unicode characters at the subject limit', () => {
  for (const [kind, prefix] of [['reply','Re: '], ['reply_all','Re: '], ['forward','Fwd: ']]) {
    for (const fits of [false,true]) {
      const base = '도'.repeat(998 - prefix.length - (fits ? 2 : 1));
      const subject = base + '📎';
      const draft = content({...input, kind, subject});
      assert.equal(draft.envelope.subject, prefix + base + (fits ? '📎' : ''));
      assert.ok(draft.bodyText.includes(subject));
    }
  }
});
