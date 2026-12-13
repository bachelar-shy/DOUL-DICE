import {cumulativePerformance, phaseEstimate} from '../services/project-execution/management-math.mjs';

const basis = {currency: 'USD', scale: 2};
const phase = (id, name, start, end, budget, rate, teamMinutes) => ({
  id, name, forecast_start: start, forecast_finish: end, state: 'active',
  fee_type: 'fixed', revision: 1, phase_revision: 1, fee_revision: 1, budget_revision: 1,
  budget: {...basis, budget_minor: String(budget), bill_rate_minor: String(rate)},
  team_count: 3, teamMinutes,
});

const phases = [
  phase('schematic', 'Schematic Design', '2023-11-01', '2023-11-29', 8100000, 10000, 42444),
  phase('development', 'Design Development', '2023-11-30', '2024-01-11', 14400000, 15000, 72000),
  phase('construction', 'Construction Documentation', '2024-01-12', '2024-03-22', 22500000, 25000, 121356),
];

const portfolio = [
  ['23001', '001 Fixed Fee Project'], ['23002', '002 Hourly Fee Project'],
  ['23003', '003 Hybrid Fee Project'], ['22601', '1234 Mission St'],
  ['22026', '1315 W Foster Ave'], ['21001', '165 11th St'], ['26002', '1680 Octavia St'],
  ['26001', '180 Natoma St'], ['23003B', '2100 Circle Rd'],
  ...Array.from({length: 24}, (_, index) => ['Z' + (index + 1), 'Synthetic filler ' + (index + 1)]),
];

const staff = [['STAFF1', 'Fixed Bar and Grill'], ['STAFF2', 'Hourly Residence'], ['STAFF3', 'Hybrid House']];
const ringInputs = {
  equal: '45000000', above: '45000001', excess: '56250000', missing: null,
};

function decimalWork(phase_id, month, logged, staffed) {
  return {phase_id, month, approved_minutes: String(logged), planned_minutes: String(staffed)};
}

// Synthetic minute/rate breakdown consistent with the observed staffed and logged
// aggregates. The true phase rates and monthly plan derivation were unavailable.
const work = [
  decimalWork('development', '2023-10', 0, 528),
  decimalWork('construction', '2023-10', 0, 216),
  decimalWork('schematic', '2023-11', 11520, 0),
  decimalWork('development', '2023-11', 4680, 792),
  decimalWork('construction', '2023-11', 0, 384),
];
const totals = phases.map(p => {
  const loggedMinutes = work.filter(r => r.phase_id === p.id).reduce((sum, r) => sum + Number(r.approved_minutes), 0);
  return {id: p.id, name: p.name, budget: p.budget, ...phaseEstimate({budget: p.budget, approved_minutes: loggedMinutes})};
});
const feeTotal = 45000000;
const loggedTotal = String(totals.reduce((sum, p) => sum + Number(p.logged_value_minor), 0));
const reportInput = {
  phases,
  work,
  budgets: phases.map(p => ({record_id: p.id, revision: 1, payload: p.budget})),
  teamPlans: phases.map(p => ({phase_id: p.id, budget_revision: 1, items: [{planned_minutes: p.teamMinutes}]})),
  invoices: [{month: '2024-04', currency: 'USD', scale: 2, tax_basis: 'net', net_minor: '0'}],
  invoiceCoverage: true,
  projectBillable: true,
};

function performance(search) {
  const feeType = search.get('feeType');
  const fullReport = cumulativePerformance(reportInput);
  const scope = {phase_id: null, billable_only: search.get('billableOnly') === '1', fee_type: feeType,
    planned_completion: phases.at(-1).forecast_finish, phases};
  if (feeType === 'hourly') {
    return {...scope, points: [], fee_filter_status: 'no_match', empty_hours_context: true,
      context_months: fullReport.points.map(p => p.month)};
  }
  return {...scope, ...fullReport};
}

const assignedTeam = [
  ['Principal', 25000, 1944, 810000],
  ['Project Manager', 15000, 6480, 1620000],
  ['Project Designer', 10000, 34020, 5670000],
].map(([role_name, billing_minor, planned_minutes, budget_minor], index) => ({
  ...basis, person_id: 'synthetic-' + index, name: 'Synthetic person ' + (index + 1),
  role_id: 'role-' + index, role_name, billing_minor: String(billing_minor),
  planned_minutes, budget_minor: String(budget_minor), eligible: true,
}));

export function projectPairedFixture(kind) {
  const records = kind === 'staff' ? staff : kind === 'rings'
    ? [...Object.keys(ringInputs), 'denied'].map(key => [key, key]) : portfolio;
  const projects = records.map(([code, name], index) => ({
    id: kind === 'rings' ? code : 'p' + (index + 1),
    name, code, role: 'manager', archived_at: null,
  }));
  const writes = [];
  const api = async (method, url) => {
    if (method !== 'GET') {
      writes.push({method, url});
      throw Error('This replay fixture is read-only');
    }
    const {pathname, searchParams} = new URL(url, 'http://127.0.0.1');
    if (pathname === '/api/projects') return {projects};
    const [, , , id, , ...endpoint] = pathname.split('/');
    const route = endpoint.join('/');
    const primary = kind === 'portfolio' && id === 'p1';
    const projectPhases = primary ? phases : [];
    switch (route) {
      case 'baselines/preview':
        return {snapshot: {phases: projectPhases, nodes: []}};
      case 'dashboard':
        return {as_of: searchParams.get('asOf'), phases: {}, deliverables: {},
          milestones: {}, plan_nodes: {}, issues: {}};
      case 'profile':
        return {profile: {}};
      case 'intake':
        return {intake: {billable: true, color: ['#08c985', '#a0d661', '#60bfe2'][Number(id?.slice(1)) - 1]}};
      case 'management/finance-access':
        return {can_write: primary};
      case 'management/summary':
        if (kind === 'rings' && id === 'denied') throw Object.assign(Error('Restricted fixture'), {status: 403});
        if (primary || kind === 'rings') {
          return {basis, can_write: primary, contracts: [], phases: totals,
            coverage: {matching_currency: true, phases: 3, budgeted: 3},
            totals: {budget_minor: String(feeTotal), logged_value_minor: primary ? loggedTotal : ringInputs[id]}};
        }
        return null;
      case 'management/performance':
        return performance(searchParams);
      case 'management/budget':
        return {items: [], can_write: primary};
      case 'master-data/fee-plan':
        return {plan: {...basis, revision: 1, fee_type: 'fixed', services_minor: String(feeTotal),
          consultants_minor: '590000', direct_minor: '0', source: 'Synthetic demo', allocations: []},
        can_write: primary, phases: projectPhases, consultants: [],
        totals: {total_planned_minor: String(feeTotal), allocated_minor: String(feeTotal), unallocated_minor: '0'}};
      case 'master-data/team-plan/schematic':
        return {budget: phases[0].budget, can_write: primary, budget_revision: 1,
          rate_as_of: '2026-12-13', candidates: assignedTeam,
          plan: {revision: 1, rate_as_of: '2026-12-13', items: assignedTeam}};
      case 'phases/order':
        return {revision: 0, phase_ids: projectPhases.map(p => p.id), can_write: primary};
      case 'phases':
        return {items: projectPhases, next_cursor: null};
      case 'work-records':
        if (kind === 'unavailableWeek') throw Object.assign(Error('Restricted fixture'), {status: 403});
        return {items: [], next_cursor: null};
      default:
        return {items: [], next_cursor: null};
    }
  };
  return {api, projects, writes};
}
