SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
BEGIN
  IF current_setting('lock_timeout') <> '5s' THEN
    RAISE EXCEPTION 'migration is not running inside a single transaction';
  END IF;
  LOCK TABLE public.users, public.auth_sessions, public.auth_challenges
    IN ACCESS EXCLUSIVE MODE;
END $$;

DROP TABLE public.auth_sessions RESTRICT;
DROP TABLE public.auth_challenges RESTRICT;
ALTER TABLE public.users DROP COLUMN password_hash RESTRICT;
