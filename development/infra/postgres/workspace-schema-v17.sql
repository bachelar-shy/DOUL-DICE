BEGIN;
CREATE TABLE dice_presence(user_id text PRIMARY KEY REFERENCES users(id),expires_at bigint NOT NULL);
CREATE TABLE dice_typing(room_id text NOT NULL,user_id text NOT NULL,expires_at bigint NOT NULL,PRIMARY KEY(room_id,user_id),FOREIGN KEY(room_id,user_id) REFERENCES members(room_id,user_id) ON DELETE CASCADE);
UPDATE dice_meta SET value='17' WHERE key='core_schema' AND value='16';
COMMIT;
