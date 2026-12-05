BEGIN;
CREATE FUNCTION dice_core_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_notify('dice_core_changed','');
 RETURN NEW;
END $$;
CREATE TRIGGER dice_core_stream_notify AFTER INSERT OR UPDATE ON dice_core_stream FOR EACH ROW EXECUTE FUNCTION dice_core_changed();
UPDATE dice_meta SET value='18' WHERE key='core_schema' AND value='17';
COMMIT;
