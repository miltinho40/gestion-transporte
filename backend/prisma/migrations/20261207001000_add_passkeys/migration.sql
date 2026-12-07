CREATE TABLE "passkey_credentials" (
    "id" UUID NOT NULL,
    "usuario_id" BIGINT NOT NULL,
    "credential_id" VARCHAR(1024) NOT NULL,
    "public_key" BYTEA NOT NULL,
    "counter" BIGINT NOT NULL DEFAULT 0,
    "transports" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "device_type" VARCHAR(40),
    "backed_up" BOOLEAN NOT NULL DEFAULT false,
    "nombre" VARCHAR(80) NOT NULL DEFAULT 'Passkey',
    "ultimo_uso_en" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "passkey_credentials_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "passkey_challenges" (
    "id" UUID NOT NULL,
    "usuario_id" BIGINT,
    "challenge" VARCHAR(255) NOT NULL,
    "proposito" VARCHAR(20) NOT NULL,
    "expira_en" TIMESTAMPTZ(6) NOT NULL,
    "usado_en" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "passkey_challenges_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "passkey_credentials_credential_id_key" ON "passkey_credentials"("credential_id");
CREATE INDEX "passkey_credentials_usuario_id_idx" ON "passkey_credentials"("usuario_id");
CREATE UNIQUE INDEX "passkey_challenges_challenge_key" ON "passkey_challenges"("challenge");
CREATE INDEX "passkey_challenges_usuario_id_idx" ON "passkey_challenges"("usuario_id");
CREATE INDEX "passkey_challenges_expira_en_idx" ON "passkey_challenges"("expira_en");

ALTER TABLE "passkey_credentials"
ADD CONSTRAINT "passkey_credentials_usuario_id_fkey"
FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "passkey_challenges"
ADD CONSTRAINT "passkey_challenges_usuario_id_fkey"
FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
