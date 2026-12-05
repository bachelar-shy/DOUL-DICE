-- Additive, isolated development migration. Version 1 remains immutable.
BEGIN;
ALTER TABLE dice_tasks.schema_version DROP CONSTRAINT schema_version_version_check;
ALTER TABLE dice_tasks.schema_version ADD CHECK(version IN (1,2));
INSERT INTO dice_tasks.schema_version(version) VALUES(2);
CREATE TABLE dice_tasks.delete_confirmations (
 item_id uuid PRIMARY KEY REFERENCES dice_tasks.items(id),
 actor_id text NOT NULL REFERENCES public.users(id),
 item_revision bigint NOT NULL CHECK(item_revision>0),
 nonce_hash text NOT NULL CHECK(nonce_hash ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz NOT NULL
);
CREATE TABLE dice_tasks.templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id text NOT NULL REFERENCES public.users(id),
 category_id uuid NOT NULL REFERENCES dice_tasks.categories(id),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 60),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 300),
 kind text NOT NULL CHECK(kind IN ('action','followup')),
 UNIQUE(owner_id,name)
);
CREATE TABLE dice_tasks.saved_filters (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id text NOT NULL REFERENCES public.users(id),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 60),
 mode text NOT NULL CHECK(mode IN ('all','today','upcoming','calendar')),
 kind text NOT NULL CHECK(kind IN ('all','action','followup')),
 sort text NOT NULL CHECK(sort IN ('due','urgency','priority','title')),
 compact boolean NOT NULL, query text NOT NULL CHECK(length(query)<=100),
 UNIQUE(owner_id,name)
);
CREATE TABLE dice_tasks.favorites (
 owner_id text NOT NULL REFERENCES public.users(id), category_id uuid NOT NULL REFERENCES dice_tasks.categories(id),
 PRIMARY KEY(owner_id,category_id)
);
REVOKE ALL ON ALL TABLES IN SCHEMA dice_tasks FROM PUBLIC;
COMMIT;
