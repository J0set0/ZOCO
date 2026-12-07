-- ZOCO · Migración 27: la inteligencia (fase 5).
--
-- La IA de ZOCO trabaja con herramientas, no con la base de datos: lee lo que la persona que le pregunta puede leer y, cuando quiere
-- cambiar algo, deja una propuesta que una persona aprueba o descarta. Estas tablas guardan:
--   · ai_settings   si la IA de la organización está parada y cuánto puede gastar al mes;
--   · ai_agents     lo que la organización ha cambiado de cada agente (los agentes en sí están en el programa);
--   · ai_runs       cada vez que un agente trabaja, con lo que contestó, lo que gastó y quién se lo pidió;
--   · ai_run_steps  cada herramienta que usó, con lo que pidió y un resumen de lo que recibió (no se cambian);
--   · ai_proposals  los cambios preparados, pendientes de que alguien los apruebe;
--   · ai_memories   lo que la IA recuerda de la organización o de una tienda.

-- CreateTable
CREATE TABLE "ai_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "paused_by_id" UUID,
    "paused_at" TIMESTAMPTZ(6),
    "monthly_limit_cents" INTEGER NOT NULL DEFAULT 500,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_agents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "autonomy" INTEGER NOT NULL DEFAULT 2,
    "extra_instructions" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_agents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_runs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID,
    "user_id" UUID,
    "agent_key" TEXT NOT NULL,
    "conversation_id" UUID NOT NULL,
    "parent_run_id" UUID,
    "screen" TEXT,
    "instruction" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'running',
    "answer" TEXT,
    "error" TEXT,
    "model" TEXT NOT NULL,
    "input_tokens" INTEGER NOT NULL DEFAULT 0,
    "output_tokens" INTEGER NOT NULL DEFAULT 0,
    "cost_micros" BIGINT NOT NULL DEFAULT 0,
    "steps" INTEGER NOT NULL DEFAULT 0,
    "finished_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_run_steps" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "tool" TEXT NOT NULL,
    "input" JSONB NOT NULL DEFAULT '{}',
    "output" TEXT,
    "is_error" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_run_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_proposals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID,
    "run_id" UUID NOT NULL,
    "decided_by_id" UUID,
    "agent_key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "before" JSONB,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "result" JSONB,
    "error" TEXT,
    "decided_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_memories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID,
    "run_id" UUID,
    "created_by_id" UUID,
    "kind" TEXT NOT NULL DEFAULT 'fact',
    "text" TEXT NOT NULL,
    "agent_key" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_memories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_settings_paused_by_id_idx" ON "ai_settings"("paused_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_settings_organization_id_key" ON "ai_settings"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_agents_organization_id_key_key" ON "ai_agents"("organization_id", "key");

-- CreateIndex
CREATE INDEX "ai_runs_organization_id_created_at_idx" ON "ai_runs"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_runs_conversation_id_created_at_idx" ON "ai_runs"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_runs_parent_run_id_idx" ON "ai_runs"("parent_run_id");

-- CreateIndex
CREATE INDEX "ai_runs_store_id_idx" ON "ai_runs"("store_id");

-- CreateIndex
CREATE INDEX "ai_runs_user_id_idx" ON "ai_runs"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_runs_id_organization_id_key" ON "ai_runs"("id", "organization_id");

-- CreateIndex
CREATE INDEX "ai_run_steps_organization_id_idx" ON "ai_run_steps"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_run_steps_run_id_position_key" ON "ai_run_steps"("run_id", "position");

-- CreateIndex
CREATE INDEX "ai_proposals_organization_id_status_created_at_idx" ON "ai_proposals"("organization_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "ai_proposals_store_id_idx" ON "ai_proposals"("store_id");

-- CreateIndex
CREATE INDEX "ai_proposals_run_id_idx" ON "ai_proposals"("run_id");

-- CreateIndex
CREATE INDEX "ai_proposals_decided_by_id_idx" ON "ai_proposals"("decided_by_id");

-- CreateIndex
CREATE INDEX "ai_memories_organization_id_created_at_idx" ON "ai_memories"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_memories_store_id_idx" ON "ai_memories"("store_id");

-- CreateIndex
CREATE INDEX "ai_memories_run_id_idx" ON "ai_memories"("run_id");

-- CreateIndex
CREATE INDEX "ai_memories_created_by_id_idx" ON "ai_memories"("created_by_id");

-- AddForeignKey
ALTER TABLE "ai_settings" ADD CONSTRAINT "ai_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_settings" ADD CONSTRAINT "ai_settings_paused_by_id_fkey" FOREIGN KEY ("paused_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_agents" ADD CONSTRAINT "ai_agents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_run_steps" ADD CONSTRAINT "ai_run_steps_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_run_steps" ADD CONSTRAINT "ai_run_steps_run_id_organization_id_fkey" FOREIGN KEY ("run_id", "organization_id") REFERENCES "ai_runs"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_proposals" ADD CONSTRAINT "ai_proposals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_proposals" ADD CONSTRAINT "ai_proposals_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_proposals" ADD CONSTRAINT "ai_proposals_run_id_organization_id_fkey" FOREIGN KEY ("run_id", "organization_id") REFERENCES "ai_runs"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_proposals" ADD CONSTRAINT "ai_proposals_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_memories" ADD CONSTRAINT "ai_memories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_memories" ADD CONSTRAINT "ai_memories_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_memories" ADD CONSTRAINT "ai_memories_run_id_organization_id_fkey" FOREIGN KEY ("run_id", "organization_id") REFERENCES "ai_runs"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_memories" ADD CONSTRAINT "ai_memories_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ai_settings · Cómo quiere la organización su IA: si está parada y cuánto puede gastar al mes
ALTER TABLE "ai_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_settings" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "ai_settings" TO zoco_app;
CREATE POLICY ai_settings_propia ON "ai_settings" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "ai_settings" ADD CONSTRAINT "ai_settings_monthly_limit_cents_no_negativo" CHECK ("monthly_limit_cents" >= 0);

-- ai_agents · Lo que la organización ha cambiado de cada agente: si está activo, hasta dónde puede llegar y sus instrucciones propias
ALTER TABLE "ai_agents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_agents" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "ai_agents" TO zoco_app;
CREATE POLICY ai_agents_propia ON "ai_agents" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "ai_agents" ADD CONSTRAINT "ai_agents_autonomy_check" CHECK ("autonomy" BETWEEN 0 AND 2);
ALTER TABLE "ai_agents" ADD CONSTRAINT "ai_agents_instructions_check" CHECK ("extra_instructions" IS NULL OR length("extra_instructions") <= 2000);

-- ai_runs · Cada vez que un agente trabaja: quién se lo pidió, desde qué pantalla, qué contestó y cuánto costó
ALTER TABLE "ai_runs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_runs" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "ai_runs" TO zoco_app;
CREATE POLICY ai_runs_propia ON "ai_runs" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_input_tokens_no_negativo" CHECK ("input_tokens" >= 0);
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_output_tokens_no_negativo" CHECK ("output_tokens" >= 0);
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_cost_micros_no_negativo" CHECK ("cost_micros" >= 0);
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_steps_no_negativo" CHECK ("steps" >= 0);
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_status_check" CHECK ("status" IN ('running', 'done', 'failed', 'stopped'));

-- ai_run_steps · Cada herramienta que usa un agente en una ejecución, con lo que pidió y un resumen de lo que recibió
ALTER TABLE "ai_run_steps" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_run_steps" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "ai_run_steps" TO zoco_app;
CREATE POLICY ai_run_steps_propia ON "ai_run_steps" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- ai_proposals · Un cambio que un agente deja preparado para que una persona lo apruebe o lo descarte
ALTER TABLE "ai_proposals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_proposals" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "ai_proposals" TO zoco_app;
CREATE POLICY ai_proposals_propia ON "ai_proposals" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "ai_proposals" ADD CONSTRAINT "ai_proposals_status_check" CHECK ("status" IN ('pending', 'applied', 'discarded', 'failed'));

-- ai_memories · Lo que la IA recuerda de la organización o de una tienda: datos, gustos, decisiones e investigaciones
ALTER TABLE "ai_memories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_memories" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "ai_memories" TO zoco_app;
CREATE POLICY ai_memories_propia ON "ai_memories" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "ai_memories" ADD CONSTRAINT "ai_memories_kind_check" CHECK ("kind" IN ('fact', 'preference', 'decision', 'research'));
ALTER TABLE "ai_memories" ADD CONSTRAINT "ai_memories_text_check" CHECK (length("text") BETWEEN 1 AND 4000);

-- Los pasos de una ejecución no se cambian: la aplicación solo puede leerlos y añadirlos (se borran con su ejecución).
REVOKE UPDATE ON "ai_run_steps" FROM zoco_app;

-- Dos permisos nuevos: usar la IA (preguntarle y decidir sobre lo que propone) y llevarla (pararla, su tope de gasto y sus agentes).
-- Los tienen de partida quien es propietario y quien administra. Para aplicar una propuesta hace falta, además, el permiso de lo
-- que esa propuesta cambia: la IA no da a nadie más manos de las que ya tiene.
INSERT INTO "permissions" ("key", "description") VALUES
  ('ia.usar', 'Preguntar a la IA y aprobar o descartar lo que propone'),
  ('ia.gestionar', 'Parar la IA, fijar cuánto puede gastar y cambiar sus agentes y su memoria')
ON CONFLICT ("key") DO NOTHING;
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r CROSS JOIN "permissions" p
WHERE r."organization_id" IS NULL AND r."key" IN ('propietario', 'administrador') AND p."key" IN ('ia.usar', 'ia.gestionar')
ON CONFLICT DO NOTHING;
