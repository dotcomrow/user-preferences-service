CREATE SCHEMA IF NOT EXISTS preferences AUTHORIZATION user_preferences_owner;
REVOKE ALL ON SCHEMA preferences FROM PUBLIC;
GRANT USAGE ON SCHEMA preferences TO user_preferences_app;

CREATE OR REPLACE FUNCTION preferences.jsonb_set_deep(
  target jsonb,
  path text[],
  new_value jsonb
) RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
STRICT
AS $$
DECLARE
  result jsonb := target;
  path_index integer;
  prefix text[];
  existing jsonb;
BEGIN
  IF coalesce(array_length(path, 1), 0) = 0 THEN
    RAISE EXCEPTION 'Preference path cannot be empty';
  END IF;
  IF array_length(path, 1) > 1 THEN
    FOR path_index IN 1..array_length(path, 1) - 1 LOOP
      prefix := path[1:path_index];
      existing := result #> prefix;
      IF existing IS NULL OR jsonb_typeof(existing) NOT IN ('object', 'array') THEN
        result := jsonb_set(result, prefix, '{}'::jsonb, true);
      END IF;
    END LOOP;
  END IF;
  RETURN jsonb_set(result, path, new_value, true);
END;
$$;

CREATE TABLE IF NOT EXISTS preferences.user_preferences (
  user_id text PRIMARY KEY,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_preferences_root_object CHECK (jsonb_typeof(preferences) = 'object'),
  CONSTRAINT user_preferences_user_id_not_blank CHECK (length(btrim(user_id)) > 0)
);

ALTER TABLE preferences.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE preferences.user_preferences FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_preferences_owner_policy ON preferences.user_preferences;
CREATE POLICY user_preferences_owner_policy ON preferences.user_preferences
  FOR ALL
  TO user_preferences_app
  USING (user_id = current_setting('preferences.user_id', true))
  WITH CHECK (user_id = current_setting('preferences.user_id', true));

REVOKE ALL ON preferences.user_preferences FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON preferences.user_preferences TO user_preferences_app;
REVOKE ALL ON FUNCTION preferences.jsonb_set_deep(jsonb, text[], jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION preferences.jsonb_set_deep(jsonb, text[], jsonb) TO user_preferences_app;

COMMENT ON TABLE preferences.user_preferences IS
  'One durable JSONB preferences object per stable suncoast_identity_id.';
COMMENT ON COLUMN preferences.user_preferences.user_id IS
  'Stable suncoast_identity_id claim; never the generated Keycloak sub claim.';
