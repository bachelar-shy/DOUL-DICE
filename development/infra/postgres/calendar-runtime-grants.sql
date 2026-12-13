-- Explicitly apply to a release-approved module role, never PUBLIC.
-- Role is created and provisioned by the release runner.
GRANT USAGE ON SCHEMA dice_calendar TO dice_calendar_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA dice_calendar TO dice_calendar_runtime;
GRANT INSERT ON dice_calendar.calendars,dice_calendar.calendar_grants,dice_calendar.events,dice_calendar.attendees,dice_calendar.event_versions,dice_calendar.activity,dice_calendar.command_receipts TO dice_calendar_runtime;
GRANT UPDATE ON dice_calendar.calendars,dice_calendar.calendar_grants,dice_calendar.events,dice_calendar.attendees TO dice_calendar_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA dice_calendar TO dice_calendar_runtime;
-- Read shared authorization state without changing shared ownership.
GRANT SELECT ON public.users,public.employee_profiles,dice_tasks.projects,dice_tasks.project_members TO dice_calendar_runtime;
GRANT USAGE ON SCHEMA dice_tasks TO dice_calendar_runtime;
GRANT SELECT,INSERT,UPDATE ON public.dice_core_stream TO dice_calendar_runtime;
