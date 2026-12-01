-- ZOCO · Migración 10: el aspecto de cada tienda.

-- Un tema es la plantilla con la que se pinta una tienda (Lujo sereno, Moda editorial…) y, más adelante, sus ajustes de colores y letras.
-- Una tienda puede tener varios guardados, pero solo uno activo: el que ve el público.
CREATE TABLE "themes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "template_key" TEXT NOT NULL,
    "design_tokens" JSONB NOT NULL DEFAULT '{}',
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "themes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "themes_id_store_id_key" ON "themes"("id", "store_id");
CREATE INDEX "themes_organization_id_idx" ON "themes"("organization_id");
CREATE INDEX "themes_store_id_idx" ON "themes"("store_id");
ALTER TABLE "themes" ADD CONSTRAINT "themes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "themes" ADD CONSTRAINT "themes_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "themes" ADD CONSTRAINT "themes_template_key_check" CHECK ("template_key" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length("template_key") <= 64);
ALTER TABLE "themes" ADD CONSTRAINT "themes_name_check" CHECK (length(btrim("name")) BETWEEN 1 AND 80);

-- Cada organización solo ve los suyos, y la base de datos no deja tener dos activos en la misma tienda.
ALTER TABLE "themes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "themes" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "themes" TO zoco_app;
CREATE POLICY themes_propia ON "themes" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
CREATE UNIQUE INDEX "themes_un_tema_activo" ON "themes" ("store_id") WHERE "is_active";
