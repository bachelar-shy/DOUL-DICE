import { apply, newState } from './domain.mjs';

export function workplaceTestSeed(today, { accounts, reviewer, alternate }) {
  const year = Number(today.slice(0,4));
  const week = [[], ...Array.from({length:5}, () => [[480,720],[780,1020]]), []];
  const units = ['day','am','pm','hour'];
  const state = newState({
    employees: Object.fromEntries(accounts.map(id => [id, {
      active:true, team:'dice-test', admin:id === reviewer, approvers:[id === reviewer ? alternate : reviewer],
      employmentStart:`${year}-01-01`,
    }])),
    schedules: Object.fromEntries(accounts.map(id => [id, {
      revision:'test-8444', timeZone:'Asia/Ho_Chi_Minh', week, holidays:[`${year}-01-01`,`${year+1}-01-01`],
    }])),
    types:{
      annual:{revision:'test-8444', debit:true, dayMinutes:480, units,
        monthlyAccrualMinutes:480, carryoverLimitMinutes:960, carryoverExpiry:'03-31'},
      unpaid:{revision:'test-8444', debit:false, dayMinutes:480, units},
    },
  });
  for (const employee of accounts) for (const y of [year, year + 1]) {
    apply(state, reviewer, 'grant', { employee, type:'annual', effective:`${y}-01-01`,
      expires:`${y}-12-31`, reference:`test-opening-${y}`, minutes:4800 }, today);
  }
  return state;
}
