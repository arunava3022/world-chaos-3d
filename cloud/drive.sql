-- Apply once in a single transaction on the existing world_chaos database.
CREATE TABLE game.drive_saves (
 player_id uuid PRIMARY KEY REFERENCES game.players(player_id),
 revision bigint NOT NULL DEFAULT 1,
 state jsonb NOT NULL CHECK(jsonb_typeof(state) = 'object'),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
-- split
ALTER TABLE game.drive_saves ENABLE ROW LEVEL SECURITY;
-- split
REVOKE ALL ON game.drive_saves FROM PUBLIC, authenticated;
-- split
CREATE TRIGGER bump_drive BEFORE UPDATE ON game.drive_saves
 FOR EACH ROW EXECUTE FUNCTION game.bump_revision();
-- split
CREATE FUNCTION public.drive_sync(op text, rev bigint, payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog AS $$
DECLARE uid text:=auth.user_id()::text; pid uuid; prev bigint; snap jsonb;
BEGIN
 IF uid IS NULL OR NOT EXISTS (SELECT 1 FROM neon_auth."user" WHERE id::text=uid) THEN
  RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';
 END IF;
 INSERT INTO game.players(auth_subject) VALUES('neon:'||uid) ON CONFLICT DO NOTHING;
 SELECT player_id INTO STRICT pid FROM game.players WHERE auth_subject='neon:'||uid FOR UPDATE;
 SELECT revision,state INTO prev,snap FROM game.drive_saves WHERE player_id=pid;
 IF op='drive' THEN
  IF coalesce(prev,0) IS DISTINCT FROM rev THEN RETURN '{"conflict":true}'; END IF;
  IF jsonb_typeof(payload) IS DISTINCT FROM 'object'
    OR payload - ARRAY['city','activities','options','paint']::text[] <> '{}'::jsonb
    OR octet_length(payload::text)>262144
    OR EXISTS (SELECT 1 FROM jsonb_each(payload) WHERE jsonb_typeof(value)<>'string')
  THEN RAISE EXCEPTION 'Invalid drive'; END IF;
  INSERT INTO game.drive_saves(player_id,state) VALUES(pid,payload)
  ON CONFLICT(player_id) DO UPDATE SET state=excluded.state RETURNING revision INTO prev;
  RETURN jsonb_build_object('driveRev',prev);
 ELSIF op='read' THEN RETURN jsonb_build_object('driveRev',coalesce(prev,0),'drive',snap);
 ELSE RAISE EXCEPTION 'Invalid save operation'; END IF;
END $$;
-- split
REVOKE ALL ON FUNCTION public.drive_sync(text,bigint,jsonb) FROM PUBLIC;
-- split
GRANT EXECUTE ON FUNCTION public.drive_sync(text,bigint,jsonb) TO authenticated;
-- split
NOTIFY pgrst, 'reload schema';
