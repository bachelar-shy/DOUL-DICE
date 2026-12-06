import test from 'node:test';
import assert from 'node:assert/strict';
import {hoursText,parseHours,monthPeriod} from '../apps/web/project-execution/rea-workflows.js';
test('REA timesheet duration uses H:MM and strict minutes bound',()=>{
 assert.equal(hoursText(null),'—');assert.equal(hoursText(0),'0:00');assert.equal(hoursText(150),'2:30');
 for(const [s,v] of [['2:30',150],['0:01',1],['24:00',1440],['0:00',null],['24:01',null],['2:60',null],['2.5',150],['24.001',null],['1.25',75],['0.001',null],['-1:10',null]])assert.equal(parseHours(s),v,s);
});
test('REA month range respects leap years and cross-year navigation',()=>{
 assert.equal(monthPeriod('2024-02-01').days.length,29);assert.equal(monthPeriod('2026-12-06').days.length,31);assert.equal(monthPeriod('2026-12-06',1).start,'2027-01-01');assert.equal(monthPeriod('2027-01-01',-1).start,'2026-12-01');
});
