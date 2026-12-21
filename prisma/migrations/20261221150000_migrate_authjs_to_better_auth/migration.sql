-- Non-destructive migration from Auth.js v5 (next-auth) to Better Auth.
-- Preserves all existing rows in "users" (including "lineUserId" and all app relations).

-- 1. Migrate "users" table
DO $$
BEGIN
  -- Backfill NULL emails before enforcing NOT NULL
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'users'
      AND column_name = 'email'
      AND is_nullable = 'YES'
  ) THEN
    UPDATE "users" SET "email" = "id" || '@placeholder.local' WHERE "email" IS NULL;
    ALTER TABLE "users" ALTER COLUMN "email" SET NOT NULL;
  END IF;

  -- Safely convert "emailVerified" from nullable timestamp to non-null boolean
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'users'
      AND column_name = 'emailVerified'
      AND data_type IN ('timestamp without time zone', 'timestamp with time zone')
  ) THEN
    ALTER TABLE "users" ADD COLUMN "emailVerified_bool" BOOLEAN NOT NULL DEFAULT false;
    UPDATE "users" SET "emailVerified_bool" = ("emailVerified" IS NOT NULL);
    ALTER TABLE "users" DROP COLUMN "emailVerified";
    ALTER TABLE "users" RENAME COLUMN "emailVerified_bool" TO "emailVerified";
  END IF;
END $$;

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "role" TEXT NOT NULL DEFAULT 'viewer';
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- 2. Migrate "sessions" table
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'sessions'
      AND column_name = 'sessionToken'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'sessions'
      AND column_name = 'token'
  ) THEN
    ALTER TABLE "sessions" RENAME COLUMN "sessionToken" TO "token";
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'sessions'
      AND column_name = 'expires'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'sessions'
      AND column_name = 'expiresAt'
  ) THEN
    ALTER TABLE "sessions" RENAME COLUMN "expires" TO "expiresAt";
  END IF;
END $$;

ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "ipAddress" TEXT;
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "userAgent" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "sessions_token_key" ON "sessions"("token");
CREATE INDEX IF NOT EXISTS "sessions_userId_idx" ON "sessions"("userId");

-- 3. Migrate "accounts" table
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "accountId" TEXT;
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "providerId" TEXT;
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "accessToken" TEXT;
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "refreshToken" TEXT;
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "idToken" TEXT;
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "accessTokenExpiresAt" TIMESTAMP(3);
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "refreshTokenExpiresAt" TIMESTAMP(3);
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "password" TEXT;
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'accounts'
      AND column_name = 'providerAccountId'
  ) THEN
    UPDATE "accounts" SET "accountId" = COALESCE("accountId", "providerAccountId") WHERE "accountId" IS NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'accounts'
      AND column_name = 'provider'
  ) THEN
    UPDATE "accounts" SET "providerId" = COALESCE("providerId", "provider") WHERE "providerId" IS NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'accounts'
      AND column_name = 'access_token'
  ) THEN
    UPDATE "accounts" SET "accessToken" = COALESCE("accessToken", "access_token") WHERE "accessToken" IS NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'accounts'
      AND column_name = 'refresh_token'
  ) THEN
    UPDATE "accounts" SET "refreshToken" = COALESCE("refreshToken", "refresh_token") WHERE "refreshToken" IS NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'accounts'
      AND column_name = 'id_token'
  ) THEN
    UPDATE "accounts" SET "idToken" = COALESCE("idToken", "id_token") WHERE "idToken" IS NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'accounts'
      AND column_name = 'expires_at'
  ) THEN
    UPDATE "accounts"
    SET "accessTokenExpiresAt" = COALESCE("accessTokenExpiresAt", to_timestamp("expires_at"))
    WHERE "accessTokenExpiresAt" IS NULL AND "expires_at" IS NOT NULL;
  END IF;

  UPDATE "accounts" SET "accountId" = "id" WHERE "accountId" IS NULL;
  UPDATE "accounts" SET "providerId" = 'legacy' WHERE "providerId" IS NULL;

  ALTER TABLE "accounts" ALTER COLUMN "accountId" SET NOT NULL;
  ALTER TABLE "accounts" ALTER COLUMN "providerId" SET NOT NULL;

  DROP INDEX IF EXISTS "accounts_provider_providerAccountId_key";

  ALTER TABLE "accounts" DROP COLUMN IF EXISTS "type";
  ALTER TABLE "accounts" DROP COLUMN IF EXISTS "provider";
  ALTER TABLE "accounts" DROP COLUMN IF EXISTS "providerAccountId";
  ALTER TABLE "accounts" DROP COLUMN IF EXISTS "refresh_token";
  ALTER TABLE "accounts" DROP COLUMN IF EXISTS "access_token";
  ALTER TABLE "accounts" DROP COLUMN IF EXISTS "expires_at";
  ALTER TABLE "accounts" DROP COLUMN IF EXISTS "token_type";
  ALTER TABLE "accounts" DROP COLUMN IF EXISTS "id_token";
  ALTER TABLE "accounts" DROP COLUMN IF EXISTS "session_state";
END $$;

CREATE INDEX IF NOT EXISTS "accounts_userId_idx" ON "accounts"("userId");

-- 4. Create Better Auth "verifications" table and remove legacy "verification_tokens"
CREATE TABLE IF NOT EXISTS "verifications" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),

    CONSTRAINT "verifications_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "verifications_identifier_idx" ON "verifications"("identifier");

DROP TABLE IF EXISTS "verification_tokens";
