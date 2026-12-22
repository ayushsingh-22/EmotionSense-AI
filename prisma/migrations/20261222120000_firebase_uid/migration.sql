SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
BEGIN
  IF current_setting('lock_timeout') <> '5s' THEN
    RAISE EXCEPTION 'migration is not running inside a single transaction';
  END IF;
  LOCK TABLE "users" IN ACCESS EXCLUSIVE MODE;
END $$;

ALTER TABLE "users" ADD COLUMN "firebase_uid" TEXT;
CREATE UNIQUE INDEX "users_firebase_uid_key" ON "users" ("firebase_uid");
