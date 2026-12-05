-- Fixture-first module role. No write privilege on shared DICE identity,
-- rooms, messages, or task rows. Production transactional publisher role
-- and ACL integration must be reviewed before activating the module.
GRANT USAGE ON SCHEMA dice_mail TO dice_mail_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA dice_mail TO dice_mail_runtime;
GRANT INSERT ON dice_mail.threads,dice_mail.messages,dice_mail.message_versions,dice_mail.recipients,dice_mail.drafts,dice_mail.draft_versions,dice_mail.send_jobs,dice_mail.shares,dice_mail.share_targets,dice_mail.share_grants,dice_mail.bot_notifications,dice_mail.notification_preferences,dice_mail.command_receipts,dice_mail.activity TO dice_mail_runtime;
GRANT UPDATE (revision) ON dice_mail.mailboxes TO dice_mail_runtime;
GRANT UPDATE ON dice_mail.threads,dice_mail.messages,dice_mail.drafts,dice_mail.send_jobs,dice_mail.share_targets,dice_mail.bot_notifications,dice_mail.notification_preferences TO dice_mail_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA dice_mail TO dice_mail_runtime;
GRANT SELECT ON public.users,public.employee_profiles,public.rooms,public.members,public.member_epochs,public.group_policies,public.messages,public.message_recalls,public.message_visibility TO dice_mail_runtime;
GRANT SELECT,INSERT,UPDATE ON public.dice_core_stream TO dice_mail_runtime;
