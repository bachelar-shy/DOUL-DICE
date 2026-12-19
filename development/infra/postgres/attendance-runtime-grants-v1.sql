-- Apply as the migration owner. The existing pilot uses the restricted dice_runtime role.
BEGIN;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_roles r JOIN pg_namespace n ON n.nspname = 'dice_attendance'
    WHERE r.rolname = 'dice_runtime' AND NOT (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolbypassrls)
      AND NOT pg_has_role(r.oid, n.nspowner, 'MEMBER')
  ) THEN RAISE EXCEPTION 'Restricted Attendance runtime required';
  END IF;
END;
$$;
GRANT USAGE ON SCHEMA dice_attendance TO dice_runtime;
GRANT SELECT (id,name) ON public.users, public.departments TO dice_runtime;
GRANT SELECT (user_id,department_id,enabled) ON public.employee_profiles TO dice_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA dice_attendance TO dice_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA dice_attendance TO dice_runtime;
GRANT INSERT ON dice_attendance.attendance_settings, dice_attendance.attendance_declared_locations,
  dice_attendance.attendance_segments, dice_attendance.attendance_correlations, dice_attendance.attendance_punches,
  dice_attendance.attendance_day_slices, dice_attendance.attendance_requests, dice_attendance.attendance_pending,
  dice_attendance.attendance_decisions, dice_attendance.attendance_receipts TO dice_runtime;
GRANT UPDATE (state,revision,raw_in,raw_out,approved,reviewed_revision,slice_revision,end_location,work_date,schedule)
  ON dice_attendance.attendance_segments TO dice_runtime;
GRANT DELETE ON dice_attendance.attendance_pending TO dice_runtime;
COMMIT;
