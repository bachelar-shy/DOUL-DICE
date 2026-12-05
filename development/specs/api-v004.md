# dice prototype v0.0.4 event contract
GET /api/rooms/{room}/events?after={event_seq} — member only, returns ordered events {seq,type,message}, next and more.
Initial type message.created. New messages and events are committed atomically by the database trigger; duplicate retries produce no extra events. Existing messages backfill in order during the additive schema migration. Old message/read cursors remain unchanged. Existing API preserved.
This is a durable event journal foundation, not yet edit/delete synchronization or real-time push. Client event consumption and edit/delete authorization/retention remain separate tasks.
