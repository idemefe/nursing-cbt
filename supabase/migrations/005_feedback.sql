-- New objects only. No existing table, question, CBT or attempt is changed.
CREATE TABLE private.feedback (
 id uuid PRIMARY KEY,
 type text NOT NULL CHECK (type IN ('bug','wrong_question','suggestion','other')),
 message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 1000),
 contact text NOT NULL DEFAULT '' CHECK (char_length(contact) <= 200),
 name text NOT NULL DEFAULT '' CHECK (char_length(name) <= 80),
 page text NOT NULL CHECK (char_length(page) <= 200),
 cbt_name text NOT NULL DEFAULT '' CHECK (char_length(cbt_name) <= 100),
 device_type text NOT NULL CHECK (device_type IN ('phone','tablet','desktop','unknown')),
 browser text NOT NULL CHECK (char_length(browser) <= 300),
 visitor_hash text NOT NULL CHECK (char_length(visitor_hash) = 64),
 attempt_id uuid,
 attempt_item_id uuid,
 question_id uuid,
 reason text CHECK (reason IN ('wrong_answer_key','unclear','typo','other')),
 status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','seen','fixed')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((question_id IS NULL AND attempt_item_id IS NULL AND reason IS NULL)
     OR (question_id IS NOT NULL AND attempt_item_id IS NOT NULL AND attempt_id IS NOT NULL AND reason IS NOT NULL AND type = 'wrong_question'))
);
CREATE TABLE private.feedback_rate_limits (
 subject text NOT NULL,
 window_start bigint NOT NULL,
 count integer NOT NULL CHECK (count > 0),
 PRIMARY KEY (subject, window_start)
);
-- RLS and permissions apply exclusively to the two tables created above.
ALTER TABLE private.feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.feedback_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.feedback, private.feedback_rate_limits FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
  REVOKE ALL ON private.feedback, private.feedback_rate_limits FROM anon;
 END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
  REVOKE ALL ON private.feedback, private.feedback_rate_limits FROM authenticated;
 END IF;
END $$;
GRANT SELECT, INSERT, UPDATE ON private.feedback TO nursing_runtime;
GRANT SELECT, INSERT, UPDATE ON private.feedback_rate_limits TO nursing_runtime;
CREATE POLICY feedback_backend_only ON private.feedback FOR ALL TO nursing_runtime USING (true) WITH CHECK (true);
CREATE POLICY feedback_limits_backend_only ON private.feedback_rate_limits FOR ALL TO nursing_runtime USING (true) WITH CHECK (true);
CREATE INDEX feedback_inbox ON private.feedback (created_at DESC, id);
CREATE INDEX feedback_filter ON private.feedback (status, type, created_at DESC);
