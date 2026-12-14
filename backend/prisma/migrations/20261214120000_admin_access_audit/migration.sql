-- Additive admin access policy, durable intent and serialization barrier. No existing row is changed.
CREATE TABLE "admin_user_access" (
  "user_id" TEXT NOT NULL, "version" INTEGER NOT NULL DEFAULT 1,
  "plan" "SubscriptionPlan", "deep_analysis" BOOLEAN, "starts_at" TIMESTAMPTZ NOT NULL,
  "expires_at" TIMESTAMPTZ, "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "admin_user_access_pkey" PRIMARY KEY ("user_id"),
  CONSTRAINT "admin_user_access_user_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "admin_user_access_version_positive" CHECK ("version" > 0),
  CONSTRAINT "admin_user_access_dates_valid" CHECK ("expires_at" IS NULL OR "expires_at" > "starts_at")
);
CREATE TABLE "admin_operations" (
  "id" UUID NOT NULL, "actor_uid" TEXT NOT NULL, "target_uid" TEXT NOT NULL,
  "action" TEXT NOT NULL, "reason" TEXT NOT NULL, "payload_hash" CHAR(64) NOT NULL,
  "idempotency_key" UUID NOT NULL, "status" TEXT NOT NULL, "before_json" JSONB,
  "after_json" JSONB, "result_code" TEXT, "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMPTZ,
  CONSTRAINT "admin_operations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "admin_operations_actor_key_key" UNIQUE ("actor_uid", "idempotency_key"),
  CONSTRAINT "admin_operations_action_valid" CHECK ("action" IN ('access','status','revoke-sessions','administration')),
  CONSTRAINT "admin_operations_status_valid" CHECK ("status" IN ('PENDING','COMPLETED','FAILED','PARTIAL','RECONCILIATION_REQUIRED')),
  CONSTRAINT "admin_operations_reason_valid" CHECK (char_length("reason") BETWEEN 10 AND 500)
);
CREATE INDEX "admin_operations_created_id_idx" ON "admin_operations" ("created_at" DESC, "id" DESC);
CREATE INDEX "admin_operations_target_created_idx" ON "admin_operations" ("target_uid", "created_at" DESC);
CREATE TABLE "admin_authority_state" (
  "id" TEXT NOT NULL, "active_operation_id" UUID, "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "admin_authority_state_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "admin_authority_state_global_only" CHECK ("id" = 'global'),
  CONSTRAINT "admin_authority_state_active_fkey" FOREIGN KEY ("active_operation_id") REFERENCES "admin_operations"("id") ON DELETE RESTRICT,
  CONSTRAINT "admin_authority_state_active_key" UNIQUE ("active_operation_id")
);
INSERT INTO "admin_authority_state" ("id") VALUES ('global');
