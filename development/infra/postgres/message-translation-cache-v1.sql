BEGIN;
CREATE TABLE public.dice_message_translation_cache (
 room_id text NOT NULL,
 message_id text NOT NULL,
 revision bigint NOT NULL CHECK (revision>=0),
 source_digest text NOT NULL CHECK (source_digest ~ '^[a-f0-9]{64}$'),
 target_lang text NOT NULL CHECK (target_lang IN ('ko','vi','en')),
 provider_namespace text NOT NULL CHECK (length(provider_namespace) BETWEEN 1 AND 160),
 source_lang text NOT NULL CHECK (source_lang IN ('ko','vi','en','unknown')),
 unchanged boolean NOT NULL,
 translated_text text,
 expires_at timestamptz NOT NULL,
 PRIMARY KEY(room_id,message_id,target_lang),
 FOREIGN KEY(room_id,message_id) REFERENCES public.messages(room_id,id) ON DELETE CASCADE,
 CHECK ((unchanged AND translated_text IS NULL) OR
        (NOT unchanged AND translated_text IS NOT NULL AND length(translated_text) BETWEEN 1 AND 6000))
);
CREATE INDEX dice_message_translation_cache_message ON public.dice_message_translation_cache(message_id);
CREATE INDEX dice_message_translation_cache_expiry ON public.dice_message_translation_cache(expires_at);
REVOKE ALL ON public.dice_message_translation_cache FROM PUBLIC;
CREATE FUNCTION public.dice_purge_message_translation_cache() RETURNS trigger
 LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_TABLE_NAME='messages' THEN
  DELETE FROM public.dice_message_translation_cache WHERE message_id=OLD.id;
 ELSE
  DELETE FROM public.dice_message_translation_cache WHERE message_id=NEW.message_id;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.dice_purge_message_translation_cache() FROM PUBLIC;
CREATE TRIGGER dice_translation_cache_on_edit AFTER INSERT OR UPDATE ON public.message_edits
 FOR EACH ROW EXECUTE FUNCTION public.dice_purge_message_translation_cache();
CREATE TRIGGER dice_translation_cache_on_recall AFTER INSERT ON public.message_recalls
 FOR EACH ROW EXECUTE FUNCTION public.dice_purge_message_translation_cache();
CREATE TRIGGER dice_translation_cache_on_text_change AFTER UPDATE OF text ON public.messages
 FOR EACH ROW WHEN (OLD.text IS DISTINCT FROM NEW.text)
 EXECUTE FUNCTION public.dice_purge_message_translation_cache();
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='dice_runtime') THEN
  GRANT SELECT,INSERT,UPDATE,DELETE ON public.dice_message_translation_cache TO dice_runtime;
  GRANT EXECUTE ON FUNCTION public.dice_purge_message_translation_cache() TO dice_runtime;
 END IF;
END $$;
COMMIT;
