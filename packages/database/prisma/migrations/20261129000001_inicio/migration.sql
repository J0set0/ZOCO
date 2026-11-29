-- ZOCO · Migración 1: organizaciones, usuarios, permisos, tiendas y auditoría.
-- Primera parte: tablas (generada desde prisma/schema.prisma).
-- Segunda parte: separación entre organizaciones (RLS), escrita a mano.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "citext";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "store_status" AS ENUM ('draft', 'published', 'archived');

-- CreateEnum
CREATE TYPE "actor_type" AS ENUM ('user', 'agent', 'system');

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" CITEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "mfa_secret" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "store_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stores" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "status" "store_status" NOT NULL DEFAULT 'draft',
    "default_language" TEXT NOT NULL DEFAULT 'es',
    "default_currency" CHAR(3) NOT NULL DEFAULT 'EUR',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "stores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_domains" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "hostname" CITEXT NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "ssl_status" TEXT NOT NULL DEFAULT 'pendiente',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_domains_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_settings" (
    "store_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "branding" JSONB NOT NULL DEFAULT '{}',
    "seo" JSONB NOT NULL DEFAULT '{}',
    "ai" JSONB NOT NULL DEFAULT '{}',
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_settings_pkey" PRIMARY KEY ("store_id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID,
    "actor_user_id" UUID,
    "actor_type" "actor_type" NOT NULL DEFAULT 'user',
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "data" JSONB NOT NULL DEFAULT '{}',
    "ip" INET,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "roles_organization_id_key_key" ON "roles"("organization_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_key_key" ON "permissions"("key");

-- CreateIndex
CREATE INDEX "memberships_organization_id_idx" ON "memberships"("organization_id");

-- CreateIndex
CREATE INDEX "memberships_user_id_idx" ON "memberships"("user_id");

-- CreateIndex
CREATE INDEX "stores_organization_id_idx" ON "stores"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "stores_organization_id_slug_key" ON "stores"("organization_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "stores_id_organization_id_key" ON "stores"("id", "organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "store_domains_hostname_key" ON "store_domains"("hostname");

-- CreateIndex
CREATE INDEX "store_domains_organization_id_idx" ON "store_domains"("organization_id");

-- CreateIndex
CREATE INDEX "store_domains_store_id_idx" ON "store_domains"("store_id");

-- CreateIndex
CREATE INDEX "store_settings_organization_id_idx" ON "store_settings"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "store_settings_store_id_organization_id_key" ON "store_settings"("store_id", "organization_id");

-- CreateIndex
CREATE INDEX "audit_logs_organization_id_created_at_idx" ON "audit_logs"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_store_id_idx" ON "audit_logs"("store_id");

-- AddForeignKey
ALTER TABLE "roles" ADD CONSTRAINT "roles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stores" ADD CONSTRAINT "stores_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_domains" ADD CONSTRAINT "store_domains_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_domains" ADD CONSTRAINT "store_domains_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_settings" ADD CONSTRAINT "store_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_settings" ADD CONSTRAINT "store_settings_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────────────────────
-- SEGUNDA PARTE · Separación entre organizaciones
-- ─────────────────────────────────────────────────────────────────────────────
-- La aplicación se conecta con el usuario «zoco_app», que NO puede saltarse estas
-- reglas. En cada petición fija dos valores de sesión:
--   app.organization_id → la organización con la que se está trabajando
--   app.user_id         → la persona que ha entrado
-- Sin esos valores, las tablas protegidas no devuelven ninguna fila.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zoco_app') THEN
    CREATE ROLE zoco_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END $$;

CREATE FUNCTION app_organization_id() RETURNS uuid
  LANGUAGE sql STABLE AS
  $$ SELECT NULLIF(current_setting('app.organization_id', true), '')::uuid $$;

CREATE FUNCTION app_user_id() RETURNS uuid
  LANGUAGE sql STABLE AS
  $$ SELECT NULLIF(current_setting('app.user_id', true), '')::uuid $$;

-- La moneda de la tienda es un código de tres letras mayúsculas (EUR, USD…).
ALTER TABLE "stores" ADD CONSTRAINT "stores_default_currency_check" CHECK ("default_currency" ~ '^[A-Z]{3}$');

-- Permisos del usuario de la aplicación.
GRANT USAGE ON SCHEMA public TO zoco_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  "organizations", "users", "roles", "role_permissions", "memberships",
  "stores", "store_domains", "store_settings" TO zoco_app;
GRANT SELECT ON "permissions" TO zoco_app;
-- La auditoría solo se puede leer y añadir: nunca modificar ni borrar.
GRANT SELECT, INSERT ON "audit_logs" TO zoco_app;

-- Reglas de separación.
ALTER TABLE "organizations"  ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organizations"  FORCE  ROW LEVEL SECURITY;
ALTER TABLE "roles"          ENABLE ROW LEVEL SECURITY;
ALTER TABLE "roles"          FORCE  ROW LEVEL SECURITY;
ALTER TABLE "memberships"    ENABLE ROW LEVEL SECURITY;
ALTER TABLE "memberships"    FORCE  ROW LEVEL SECURITY;
ALTER TABLE "stores"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stores"         FORCE  ROW LEVEL SECURITY;
ALTER TABLE "store_domains"  ENABLE ROW LEVEL SECURITY;
ALTER TABLE "store_domains"  FORCE  ROW LEVEL SECURITY;
ALTER TABLE "store_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "store_settings" FORCE  ROW LEVEL SECURITY;
ALTER TABLE "audit_logs"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs"     FORCE  ROW LEVEL SECURITY;

CREATE POLICY organizacion_propia ON "organizations" TO zoco_app
  USING ("id" = app_organization_id()) WITH CHECK ("id" = app_organization_id());

-- Los roles de sistema (sin organización) se ven desde cualquiera, pero no se pueden tocar.
CREATE POLICY roles_ver ON "roles" FOR SELECT TO zoco_app
  USING ("organization_id" IS NULL OR "organization_id" = app_organization_id());
CREATE POLICY roles_crear ON "roles" FOR INSERT TO zoco_app
  WITH CHECK ("organization_id" = app_organization_id());
CREATE POLICY roles_cambiar ON "roles" FOR UPDATE TO zoco_app
  USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
CREATE POLICY roles_borrar ON "roles" FOR DELETE TO zoco_app
  USING ("organization_id" = app_organization_id());

-- Una persona ve sus propias pertenencias (para elegir organización al entrar)
-- y las de la organización en la que está trabajando. Solo puede cambiar las de esta.
CREATE POLICY pertenencias_ver ON "memberships" FOR SELECT TO zoco_app
  USING ("organization_id" = app_organization_id() OR "user_id" = app_user_id());
CREATE POLICY pertenencias_crear ON "memberships" FOR INSERT TO zoco_app
  WITH CHECK ("organization_id" = app_organization_id());
CREATE POLICY pertenencias_cambiar ON "memberships" FOR UPDATE TO zoco_app
  USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
CREATE POLICY pertenencias_borrar ON "memberships" FOR DELETE TO zoco_app
  USING ("organization_id" = app_organization_id());

CREATE POLICY tiendas_propias ON "stores" TO zoco_app
  USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
CREATE POLICY dominios_propios ON "store_domains" TO zoco_app
  USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
CREATE POLICY ajustes_propios ON "store_settings" TO zoco_app
  USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

CREATE POLICY auditoria_ver ON "audit_logs" FOR SELECT TO zoco_app
  USING ("organization_id" = app_organization_id());
CREATE POLICY auditoria_anotar ON "audit_logs" FOR INSERT TO zoco_app
  WITH CHECK ("organization_id" = app_organization_id());

-- Roles y permisos de partida.
INSERT INTO "permissions" ("key", "description") VALUES
  ('organizacion.administrar', 'Cambiar los datos y los usuarios de la organización'),
  ('tiendas.ver',              'Ver las tiendas'),
  ('tiendas.gestionar',        'Crear, editar, publicar y archivar tiendas'),
  ('auditoria.ver',            'Consultar el registro de actividad');

INSERT INTO "roles" ("organization_id", "key", "name") VALUES
  (NULL, 'propietario',   'Propietario'),
  (NULL, 'administrador', 'Administrador'),
  (NULL, 'lector',        'Solo lectura');

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r CROSS JOIN "permissions" p
WHERE r."organization_id" IS NULL AND (
     r."key" = 'propietario'
  OR (r."key" = 'administrador' AND p."key" <> 'organizacion.administrar')
  OR (r."key" = 'lector'        AND p."key" IN ('tiendas.ver'))
);
