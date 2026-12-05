\set ON_ERROR_STOP on
-- Run only against a disposable database with the existing compatibility schema.
DO $$ BEGIN IF current_database()<>'dice_design_fixture' THEN RAISE EXCEPTION 'Disposable fixture required'; END IF; END $$;
BEGIN;
DO $$
DECLARE
 w1 uuid:=gen_random_uuid();w2 uuid:=gen_random_uuid();
 p1 uuid:=gen_random_uuid();p2 uuid:=gen_random_uuid();
 c1 uuid:=gen_random_uuid();c2 uuid:=gen_random_uuid();c3 uuid:=gen_random_uuid();
 t1 uuid:=gen_random_uuid();t2 uuid:=gen_random_uuid();
 a1 uuid:=gen_random_uuid();d1 uuid:=gen_random_uuid();d2 uuid:=gen_random_uuid();
 l1 uuid:=gen_random_uuid();ref1 uuid:=gen_random_uuid();ref2 uuid:=gen_random_uuid();
 chain uuid:=gen_random_uuid();m1 uuid:=gen_random_uuid();m2 uuid:=gen_random_uuid();
 template uuid:=gen_random_uuid();rule uuid:=gen_random_uuid();receipt uuid:=gen_random_uuid();
BEGIN
 INSERT INTO public.users(id,name) VALUES ('design-a','Synthetic A'),('design-b','Synthetic B'),('design-c','Synthetic C');
 INSERT INTO dice_core.workspaces(id,code,name) VALUES (w1,'fixture-a','Synthetic A'),(w2,'fixture-b','Synthetic B');
 INSERT INTO dice_core.workspace_accounts(workspace_id,user_id) VALUES (w1,'design-a'),(w1,'design-b'),(w2,'design-c');
 INSERT INTO dice_core.projects(workspace_id,id,code,name,status) VALUES (w1,p1,'P1','Synthetic P1','active'),(w2,p2,'P2','Synthetic P2','active');
 INSERT INTO dice_tasks.categories(workspace_id,id,project_id,name) VALUES (w1,c1,p1,'Project A'),(w2,c2,p2,'Project B'),(w1,c3,NULL,'General');
 BEGIN
  INSERT INTO dice_core.workspace_accounts(workspace_id,user_id) VALUES(w1,'missing-user');
  RAISE EXCEPTION 'missing account accepted';
 EXCEPTION WHEN foreign_key_violation THEN RAISE NOTICE 'PASS existing DICE account FK'; END;
 BEGIN
  INSERT INTO dice_tasks.categories(workspace_id,project_id,name) VALUES(w1,p2,'Cross scope');
  RAISE EXCEPTION 'cross workspace accepted';
 EXCEPTION WHEN foreign_key_violation THEN RAISE NOTICE 'PASS cross-workspace project denied'; END;
 INSERT INTO dice_tasks.work_items(workspace_id,id,category_id,project_id,owner_id,created_by,title,kind,visibility,status)
 VALUES(w1,t1,c1,p1,'design-a','design-a','Synthetic task','action','project','open'),
       (w1,t2,c3,NULL,'design-a','design-a','Synthetic private task','action','private','open');
 BEGIN
  INSERT INTO dice_tasks.work_items(workspace_id,category_id,project_id,owner_id,created_by,title,kind,visibility,status)
  VALUES(w1,c3,p1,'design-a','design-a','Wrong scope','action','project','open');
  RAISE EXCEPTION 'category mismatch accepted';
 EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS category-project scope'; END;
 BEGIN
  INSERT INTO dice_tasks.work_items(workspace_id,category_id,owner_id,created_by,title,kind,visibility,status)
  VALUES(w1,c3,'design-c','design-a','Wrong owner','action','private','open');
  RAISE EXCEPTION 'foreign workspace owner accepted';
 EXCEPTION WHEN foreign_key_violation THEN RAISE NOTICE 'PASS work item owner membership'; END;
 BEGIN
  UPDATE dice_tasks.work_items SET status='done' WHERE workspace_id=w1 AND id=t1;
  RAISE EXCEPTION 'completion without timestamp accepted';
 EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS explicit completion time'; END;
 INSERT INTO dice_core.external_subjects(issuer,subject,user_id) VALUES('https://id.example.invalid','fixture-subject','design-a');
 BEGIN
  UPDATE dice_core.external_subjects SET user_id='design-b',revision=2 WHERE subject='fixture-subject';
  RAISE EXCEPTION 'identity reassignment accepted';
 EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS immutable provider subject binding'; END;
 INSERT INTO dice_tasks.assignments(workspace_id,id,work_item_id,requester_id,assignee_id,state)
 VALUES(w1,a1,t1,'design-a','design-b','pending');
 BEGIN
  INSERT INTO dice_tasks.assignments(workspace_id,work_item_id,requester_id,assignee_id,state)
  VALUES(w1,t1,'design-a','design-b','pending');
  RAISE EXCEPTION 'duplicate accountable assignment';
 EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'PASS one current accountable assignment'; END;
 INSERT INTO dice_tasks.deadline_events(workspace_id,id,work_item_id,assignment_id,ordinal,kind,deadline_at,timezone,actor_id)
 VALUES(w1,d1,t1,a1,1,'requested','2026-12-15T10:00:00+07','Asia/Ho_Chi_Minh','design-a');
 BEGIN
  INSERT INTO dice_tasks.deadline_events(workspace_id,work_item_id,assignment_id,ordinal,kind,deadline_at,timezone,actor_id,based_on_id)
  VALUES(w1,t1,a1,2,'committed','2026-12-15T10:00:00+07','Asia/Ho_Chi_Minh','design-a',d1);
  RAISE EXCEPTION 'requester self commitment accepted';
 EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS requester cannot impersonate commitment'; END;
 INSERT INTO dice_tasks.deadline_events(workspace_id,id,work_item_id,assignment_id,ordinal,kind,deadline_at,timezone,actor_id,based_on_id)
 VALUES(w1,d2,t1,a1,2,'committed','2026-12-15T10:00:00+07','Asia/Ho_Chi_Minh','design-b',d1);
 BEGIN
  UPDATE dice_tasks.deadline_events SET deadline_at=now() WHERE workspace_id=w1 AND id=d1;
  RAISE EXCEPTION 'deadline history overwritten';
 EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS immutable deadline history'; END;
 INSERT INTO public.rooms(id,name,kind,created_by) VALUES('design-room-a','Synthetic A','group','design-a'),('design-room-b','Synthetic B','group','design-a');
 INSERT INTO dice_core.room_scopes(workspace_id,room_id) VALUES(w1,'design-room-a'),(w1,'design-room-b');
 INSERT INTO public.messages(id,room_id,sender_id,client_id,text,created_at) VALUES('design-message-a','design-room-a','design-a','design-client-a','Synthetic source','2026-12-01T01:00:00Z');
 INSERT INTO public.message_edits(message_id,revision,edit_id,text,edited_at) VALUES('design-message-a',1,'design-edit-a','Synthetic revision','2026-12-01T02:00:00Z');
 BEGIN
  INSERT INTO dice_tasks.message_links(workspace_id,work_item_id,room_id,message_id,linked_by)
  VALUES(w1,t1,'design-room-b','design-message-a','design-a');
  RAISE EXCEPTION 'wrong room accepted';
 EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS pinned source room consistency'; END;
 BEGIN
  INSERT INTO dice_tasks.message_links(workspace_id,work_item_id,room_id,message_id,edit_revision,linked_by)
  VALUES(w1,t1,'design-room-a','design-message-a',2,'design-a');
  RAISE EXCEPTION 'missing source revision accepted';
 EXCEPTION WHEN foreign_key_violation THEN RAISE NOTICE 'PASS exact source revision'; END;
 INSERT INTO dice_tasks.message_links(workspace_id,id,work_item_id,room_id,message_id,edit_revision,linked_by)
 VALUES(w1,l1,t1,'design-room-a','design-message-a',1,'design-a');
 BEGIN
  UPDATE dice_tasks.message_links SET edit_revision=NULL WHERE workspace_id=w1 AND id=l1;
  RAISE EXCEPTION 'source silently changed';
 EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS source revision immutable'; END;
 INSERT INTO dice_bridge.object_refs(workspace_id,id,namespace,entity_type,external_key,version_key,model_profile)
 VALUES(w1,ref1,'design-domain','Action','action-a','revision-1','v2.6'),(w1,ref2,'design-domain','Decision','decision-a','revision-1','v2.6');
 BEGIN
  INSERT INTO dice_bridge.work_item_mappings(workspace_id,chain_id,ordinal,work_item_id,target_ref_id,target_type,relation,scope_key,state,asserted_by,model_or_rule_version,valid_from)
  VALUES(w1,gen_random_uuid(),1,t1,ref2,'Decision','implements_action','fixture','proposed','design-a','mapping-v1','2026-12-01');
  RAISE EXCEPTION 'Decision treated as Action';
 EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS Action/Decision semantic separation'; END;
 BEGIN
  INSERT INTO dice_bridge.work_item_mappings(workspace_id,chain_id,ordinal,work_item_id,target_ref_id,target_type,relation,scope_key,state,asserted_by,model_or_rule_version,valid_from)
  VALUES(w1,gen_random_uuid(),1,t1,ref1,'Action','implements_action','fixture','confirmed','design-a','mapping-v1','2026-12-01');
  RAISE EXCEPTION 'unsupported semantic mapping accepted';
 EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS confirmed mapping requires review and evidence'; END;
 INSERT INTO dice_bridge.work_item_mappings(workspace_id,id,chain_id,ordinal,work_item_id,target_ref_id,target_type,relation,scope_key,state,asserted_by,reviewed_by,authority_scope,message_link_id,model_or_rule_version,valid_from,recorded_at)
 VALUES(w1,m1,chain,1,t1,ref1,'Action','implements_action','fixture','confirmed','design-a','design-b','fixture-review',l1,'mapping-v1','2026-12-01','2026-12-02');
 BEGIN
  INSERT INTO dice_bridge.work_item_mappings(workspace_id,chain_id,ordinal,revises_id,work_item_id,target_ref_id,target_type,relation,scope_key,state,asserted_by,model_or_rule_version,valid_from,recorded_at)
  VALUES(w1,chain,2,m1,t1,ref2,'Decision','context_decision','fixture','retracted','design-a','mapping-v1','2026-12-03','2026-12-04');
  RAISE EXCEPTION 'mapping target changed in place';
 EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS correction preserves relation identity'; END;
 INSERT INTO dice_bridge.work_item_mappings(workspace_id,id,chain_id,ordinal,revises_id,work_item_id,target_ref_id,target_type,relation,scope_key,state,asserted_by,model_or_rule_version,valid_from,recorded_at)
 VALUES(w1,m2,chain,2,m1,t1,ref1,'Action','implements_action','fixture','retracted','design-a','mapping-v1','2026-12-03','2026-12-04');
 IF (SELECT count(*) FROM dice_bridge.mappings_as_of(w1,'2026-12-05','2026-12-03'))<>1 OR (SELECT count(*) FROM dice_bridge.mappings_as_of(w1,'2026-12-05','2026-12-05'))<>0 OR (SELECT count(*) FROM dice_bridge.mappings_as_of(w1,'2026-12-02','2026-12-05'))<>1 THEN
  RAISE EXCEPTION 'as-of relation history incorrect';
 END IF;
 RAISE NOTICE 'PASS effective time vs recorded time and retraction';
 BEGIN
  DELETE FROM dice_bridge.work_item_mappings WHERE workspace_id=w1 AND id=m2;
  RAISE EXCEPTION 'relation correction deleted';
 EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS relation assertions append-only'; END;
 INSERT INTO dice_tasks.templates(workspace_id,id,owner_id,category_id,name,title,kind) VALUES(w1,template,'design-a',c1,'Recurring','Synthetic','action');
 INSERT INTO dice_tasks.recurrence_rules(workspace_id,id,owner_id,template_id,timezone,starts_local,frequency,state)
 VALUES(w1,rule,'design-a',template,'Asia/Ho_Chi_Minh','2026-12-15 10:00','weekly','active');
 INSERT INTO dice_tasks.recurrence_occurrences(workspace_id,rule_id,local_slot,rule_revision,scheduled_at,work_item_id)
 VALUES(w1,rule,'2026-12-15 10:00',1,'2026-12-15T10:00:00+07',t1);
 BEGIN
  INSERT INTO dice_tasks.recurrence_occurrences(workspace_id,rule_id,local_slot,rule_revision,scheduled_at,work_item_id)
  VALUES(w1,rule,'2026-12-15 10:00',2,'2026-12-15T10:00:00+07',t2);
  RAISE EXCEPTION 'duplicate recurrence occurrence';
 EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'PASS recurrence idempotency across revisions'; END;
 INSERT INTO dice_core.command_receipts(workspace_id,actor_id,operation,request_id,request_hash,result_ref)
 VALUES(w1,'design-a','create',receipt,repeat('a',64),t1);
 BEGIN
  INSERT INTO dice_core.command_receipts(workspace_id,actor_id,operation,request_id,request_hash,result_ref)
  VALUES(w1,'design-a','create',receipt,repeat('b',64),t2);
  RAISE EXCEPTION 'duplicate command accepted';
 EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'PASS unique per-actor command idempotency'; END;
END $$;
ROLLBACK;
SELECT 'PASS all fixture invariants; fixture data rolled back' AS result;
