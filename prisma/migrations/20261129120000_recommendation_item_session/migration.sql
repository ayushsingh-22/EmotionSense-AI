SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
BEGIN
  IF current_setting('lock_timeout') <> '5s' THEN
    RAISE EXCEPTION 'migration is not running inside a single transaction';
  END IF;
  LOCK TABLE "recommendation_items" IN ACCESS EXCLUSIVE MODE;
END $$;

-- Phase 3-1: link a chosen recommendation to the activity session it started.
ALTER TABLE "recommendation_items" ADD COLUMN "activity_session_id" TEXT;
ALTER TABLE "recommendation_items" ADD CONSTRAINT "recommendation_items_activity_session_id_fkey"
  FOREIGN KEY ("activity_session_id") REFERENCES "activity_sessions"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX "recommendation_items_activity_session_id_key"
  ON "recommendation_items"("activity_session_id") WHERE "activity_session_id" IS NOT NULL;
