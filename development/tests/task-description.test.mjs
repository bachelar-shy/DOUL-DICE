import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MAX_DESCRIPTION_LENGTH,taskDescription} from '../services/tasks/task-description.mjs';

test('Task descriptions default empty and preserve bounded multiline plain text',()=>{
 assert.equal(taskDescription(), '');
 assert.equal(taskDescription('  First line\n\nSecond line  '), 'First line\n\nSecond line');
 assert.equal(taskDescription('<b>plain text</b>'),'<b>plain text</b>');
 assert.equal(taskDescription('é'.repeat(MAX_DESCRIPTION_LENGTH)).length,MAX_DESCRIPTION_LENGTH);
});

test('Task descriptions reject non-text and content beyond the Unicode character limit',()=>{
 assert.throws(()=>taskDescription(null),{status:400});
 assert.throws(()=>taskDescription('é'.repeat(MAX_DESCRIPTION_LENGTH+1)),{status:400});
});
