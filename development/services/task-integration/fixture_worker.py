"""Synthetic-only adapter to pinned DOUL Task domain source; never a live DB."""
import hashlib, json, os, pathlib, sys

source, fixture_root = (pathlib.Path(p).resolve(strict=True) for p in sys.argv[1:3])
if not (fixture_root / '.dice-task-synthetic').is_file() or source == fixture_root:
    raise SystemExit('Synthetic fixture required')
os.environ['DOUL_WORK_DB'] = str(fixture_root / 'task-fixture.sqlite')
os.environ['HOME'] = str(fixture_root)
sys.path.insert(0, str(source))
import server as task

ACTIONS = frozenset(('create','create_reconcile','edit_task','delete_prepare','delete_task','classify','recheck','done','extend','hold','resume','reopen','priority_set','plan_set','subtask_add','subtask_check','subtask_delete','reply_add','favorite_project','confirm','template_save','template_remove','filter_save','filter_remove','recurrence_create','recurrence_rule_save','recurrence_rule_state'))
ASSIGNMENTS = frozenset(('assignment_accept','assignment_propose','assignment_decide'))
REVISION = task.task_workspace.WRITE_ACTIONS

def assignments(s):
    return s.setdefault('dice_task_assignments',{})

def record_assignment(s,created):
    aid=created.get('linked_action_id')
    if not aid:return
    action=s['tasks'][aid]
    assignments(s).setdefault(created['id'],{'id':created['id'],'action_id':aid,'requester':created['user'],'assignee':action['user'],'requested_due':action['original_due'],'committed_due':None,'proposed_due':None,'proposal_note':None,'proposal_base_revision':None,'state':'pending','revision':1})

def assignment_view(s,u):
    rows={}
    for aid,a in assignments(s).items():
        if u['id'] not in (a['requester'],a['assignee']):continue
        f=s['tasks'].get(aid);t=s['tasks'].get(a['action_id'])
        if not f or not t or f.get('deleted_at') or t.get('deleted_at'):continue
        row={k:v for k,v in a.items() if k not in ('proposal_base_revision','previous_state')}
        row.update(action_status=t['status'],action_due=t['due'],requester_name=s['users'][a['requester']]['name'],assignee_name=s['users'][a['assignee']]['name'])
        rows[aid if u['id']==a['requester'] else a['action_id']]=row
    return rows

def assignment_action(s,u,operation,d):
    a=assignments(s).get(d.get('assignment_id'))
    if not a or u['id'] not in (a['requester'],a['assignee']):raise ValueError('Assignment unavailable')
    if type(d.get('assignment_revision')) is not int or d['assignment_revision']!=a['revision']:
        raise task.task_workspace.Conflict('Assignment changed')
    f=s['tasks'].get(a['id']);t=s['tasks'].get(a['action_id'])
    if not f or not t or f.get('deleted_at') or t.get('deleted_at') or f['status']=='done' or t['status']=='done':raise ValueError('Assignment unavailable')
    requester=s['users'].get(a['requester']);assignee=s['users'].get(a['assignee'])
    if not requester or not assignee or not requester['enabled'] or not assignee['enabled']:raise ValueError('Assignment unavailable')
    def sync_promise(value):
        # Preserve requested due and use the original engine's owner/revision checks.
        task.mutate(s,requester,'edit_task',{'id':f['id'],'expected_revision':task.task_workspace.revision(f),'title':f['title'],'category':f['category'],'actor':f.get('actor',''),'requested_due':f.get('requested_due'),'promise_due':value},'demo')
    if operation=='assignment_accept':
        if u['id']!=a['assignee'] or a['state']!='pending':raise ValueError('Assignment unavailable')
        if task.parse(t['due'])<=task.now():raise ValueError('Deadline expired')
        sync_promise(t['due']);a.update(state='accepted',committed_due=t['due'])
    elif operation=='assignment_propose':
        if u['id']!=a['assignee'] or a['state'] not in ('pending','accepted'):raise ValueError('Assignment unavailable')
        note=d.get('note','')
        if not isinstance(note,str) or not note.strip() or len(note)>500:raise ValueError('Reason required')
        due=task.deadline({'preset':'custom','custom':d.get('due')},s['end_hour'])
        a.update(previous_state=a['state'],state='proposed',proposed_due=due,proposal_note=note.strip(),proposal_base_revision=task.task_workspace.revision(t))
    elif operation=='assignment_decide':
        if u['id']!=a['requester'] or a['state']!='proposed' or type(d.get('approve')) is not bool:raise ValueError('Assignment unavailable')
        if d['approve']:
            if a['proposal_base_revision']!=task.task_workspace.revision(t):raise task.task_workspace.Conflict('Assignment task changed')
            # The assignee's recorded proposal authorizes precisely this due-date change.
            task.mutate(s,assignee,'extend',{'id':t['id'],'expected_revision':a['proposal_base_revision'],'preset':'custom','custom':a['proposed_due'],'reason':'기타','note':a['proposal_note']},'demo')
            sync_promise(t['due']);a.update(state='accepted',committed_due=t['due'])
        else:a['state']=a.get('previous_state','pending')
        a.update(proposed_due=None,proposal_note=None,proposal_base_revision=None);a.pop('previous_state',None)
    else:raise ValueError('Invalid assignment action')
    a['revision']+=1
    task.event(s,t,operation,assignment_id=a['id'],assignment_state=a['state'])
    task.event(s,f,operation,assignment_id=a['id'],assignment_state=a['state'])

def visible_revision(s,u):
    # Only the user's authorized view, including project summaries and assignment state.
    result=task.view(s,u,'demo',{'archive':['1'],'period':['all'],'deleted':['1']})
    result.pop('now',None)
    result['assignments']=assignment_view(s,u)
    result['sources']={k:v for k,v in s.get('dice_task_sources',{}).items() if s['tasks'].get(k,{}).get('user')==u['id']}
    return hashlib.sha256(task.task_workspace.canonical(result)).hexdigest()

def enforce_assignment_mutation(s,u,action,d):
    for a in assignments(s).values():
        key=d.get('id')
        if key not in (a['id'],a['action_id']):continue
        t=s['tasks'].get(a['action_id'],{})
        f=s['tasks'].get(a['id'],{})
        if u['id'] not in (a['requester'],a['assignee']):continue
        if action in ('delete_prepare','delete_task'):
            raise ValueError('Linked task cancellation requires both sides')
        if action=='extend' and key==a['action_id']:
            raise ValueError('Use assignment deadline negotiation')
        if action=='done':
            if key==a['action_id'] and a['state']!='accepted':
                raise ValueError('Accept the assignment before completing')
            if key==a['id'] and t.get('status')!='done':
                raise ValueError('Assigned work must be completed first')
        if action=='edit_task' and key==a['id']:
            for field in ('requested_due','promise_due','actor'):
                if field in d and d[field]!=f.get(field):
                    raise ValueError('Use assignment deadline negotiation')

def generate_recurrence(s):
    return task.task_recurrence.generate(s,task.now(),task.available,task.new_task,task.stamp,task.event)

def run(p):
    actor=p.get('actor');action=p.get('action');data=p.get('data',{})
    if action=='recurrence_tick' and actor=='__fixture_worker__':
        task.init()
        with task.state('demo',True) as state:
            before={k:visible_revision(state,v) for k,v in state['users'].items() if v.get('enabled')}
            generated=generate_recurrence(state)
            changed=[k for k,v in state['users'].items() if v.get('enabled') and before.get(k)!=visible_revision(state,v)]
            return 200,{'generated':generated,'_changed_accounts':changed}
    if actor not in ('demo0','demo1','demo2','demo3','demo4'):return 403,{'error':'Task access unavailable'}
    if not isinstance(data,dict):return 400,{'error':'Invalid task request'}
    if action not in ACTIONS|ASSIGNMENTS|{'view','detail','replies','recurrence_preview'}:return 400,{'error':'Invalid task action'}
    task.init()
    with task.state('demo',action in ACTIONS|ASSIGNMENTS) as state:
        u=state['users'].get(actor)
        if not u or not u.get('enabled'):return 403,{'error':'Task access unavailable'}
        writing=action in ACTIONS|ASSIGNMENTS
        before={k:visible_revision(state,v) for k,v in state['users'].items() if v.get('enabled')} if writing else {}
        if action=='view':
            q={k:v for k,v in data.items() if k in ('archive','deleted','deleted_page','page','period','category','search','start','end','employee')}
            if u['role']=='admin':q['employee']=[actor]
            result=task.view(state,u,'demo',q)
            if u['role']=='admin' and 'deleted_history' in result:
                deleted=sorted((t for t in state['tasks'].values() if t.get('deleted_at') and t['user']==actor),key=lambda t:(t['deleted_at'],t['id']),reverse=True)
                pages=max(1,(len(deleted)+19)//20);page=min(pages,max(1,int(task.qvalue(q,'deleted_page','1'))))
                result['deleted_history']={'page':page,'pages':pages,'total':len(deleted),'rows':[task.task_row(state,t) for t in deleted[(page-1)*20:page*20]]}
        elif action=='recurrence_preview':
            source=task.task_workspace.owned_task(state,u,data.get('source_id'))
            if source.get('status')=='done' or source.get('linked_action_id') or source.get('linked_followup_id') or source.get('assigned_by') or source['category'] not in {c['id'] for c in task.available(state,u)}:raise ValueError('Invalid recurrence source')
            if data.get('expected_revision')!=task.task_workspace.revision(source):raise task.task_workspace.Conflict('Task changed')
            now=task.now()
            if data.get('mode')=='rule':
                first=task.task_recurrence.parse_local(data.get('first_due'),now.tzinfo)
                last=task.task_recurrence.parse_local(data.get('last_due'),now.tzinfo)
                if not now<first<=last<=now+task.dt.timedelta(days=366):raise ValueError('Invalid recurrence date')
                dates=[task.task_recurrence.occurrence(first,data.get('frequency'),i) for i in range(3)]
                dates=[x for x in dates if x<=last]
                if len(dates)<2:raise ValueError('Invalid recurrence range')
            elif data.get('mode')=='batch':
                dates=task.task_workspace.occurrence_dates(data.get('first_due'),data.get('frequency'),data.get('count'),now)
            else:raise ValueError('Invalid recurrence mode')
            return 200,{'preview_dates':[x.isoformat(timespec='minutes')[:16] for x in dates]}
        elif action=='detail':result=task.task_detail(state,u,data.get('id'))
        elif action=='replies':result=task.reply_page(state,u,data.get('id'),{})
        elif action in ASSIGNMENTS:
            assignment_action(state,u,action,data);result=task.view(state,u,'demo')
        else:
            if action in REVISION and 'expected_revision' not in data:return 409,{'error':'Refresh task before changing it'}
            data=dict(data,expected_account=actor);source_links=p.get('sources',[])
            if action=='create':
                token=task.task_receipts.valid_token(data.get('create_request_id'));receipt=task.task_receipts.existing(state,u,token)
                existing_task=next((t for t in state['tasks'].values() if t['user']==actor and t.get('_create_receipt',{}).get('id')==token),None)
                if existing_task and state.get('dice_task_sources',{}).get(existing_task['id'],[])!=source_links:return 409,{'error':'Create request source mismatch'}
                if data.get('assign_employee') and not data.get('requested_due'):raise ValueError('Requested deadline required')
                if data.get('assign_employee') and data.get('promise_due'):raise ValueError('Assignee must confirm the committed deadline')
            enforce_assignment_mutation(state,u,action,data)
            outcome=task.mutate(state,u,action,data,'demo')
            if action in ('recurrence_rule_save','recurrence_rule_state'):generate_recurrence(state)
            result=task.view(state,u,'demo')
            if action=='create':
                created=next(t for t in state['tasks'].values() if t['user']==actor and t.get('_create_receipt',{}).get('id')==token)
                if source_links:
                    state.setdefault('dice_task_sources',{})[created['id']]=source_links
                    if created.get('linked_action_id'):state['dice_task_sources'][created['linked_action_id']]=source_links
                record_assignment(state,created)
                result.update(created_task_id=created['id'],replayed=receipt is not None)
            if action=='create_reconcile':result['create_reconciliation']=outcome
            if action=='delete_prepare':result['delete_confirmation']=state['tasks'][data['id']]['_delete_pending']['nonce']
        result['source_sets']={k:v for k,v in state.get('dice_task_sources',{}).items() if state['tasks'].get(k,{}).get('user')==actor and not state['tasks'][k].get('deleted_at')}
        result['assignments']=assignment_view(state,u)
        result['source_cards']={k:task.task_row(state,state['tasks'][k]) for k in result['source_sets']}
        if u['role']=='admin' and 'me' in result:result['assignment_candidates']=[{'id':v['id'],'name':v['name']} for v in state['users'].values() if v['id']!=actor and v['enabled']]
        if writing:
            result['_changed_accounts']=[k for k,v in state['users'].items() if v.get('enabled') and (k==actor or before.get(k)!=visible_revision(state,v))]
        return 200,result

try:
    raw=sys.stdin.buffer.read(65537)
    if len(raw)>65536:raise ValueError('Request too large')
    status,result=run(json.loads(raw))
except task.task_workspace.Conflict:status,result=409,{'error':'Task changed; refresh and retry'}
except (ValueError,KeyError,TypeError):status,result=400,{'error':'Task operation rejected; check required fields and permissions'}
except Exception:status,result=503,{'error':'Task service unavailable'}
print(json.dumps({'status':status,'data':result},ensure_ascii=False,separators=(',',':')))
