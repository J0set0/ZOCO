-- ZOCO · Migración 23: traducciones.

-- Cada texto de una tienda (el título de un producto, el nombre de una categoría, un botón) puede tener su traducción a cada uno de
-- los idiomas de la tienda. La propone la IA o se escribe a mano, y solo se enseña en la tienda cuando alguien la ha revisado
-- (reviewed_at) y mientras el original siga siendo el mismo (source_hash es la huella del texto del que se tradujo).
CREATE TABLE "translations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "field" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "is_machine" BOOLEAN NOT NULL DEFAULT false,
    "reviewed_at" TIMESTAMPTZ(6),
    "source_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "translations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "translations_store_id_entity_type_entity_id_field_language_key" ON "translations"("store_id", "entity_type", "entity_id", "field", "language");
CREATE INDEX "translations_organization_id_idx" ON "translations"("organization_id");

ALTER TABLE "translations" ADD CONSTRAINT "translations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "translations" ADD CONSTRAINT "translations_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- translations · Traducciones de los textos de la tienda
ALTER TABLE "translations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "translations" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "translations" TO zoco_app;
CREATE POLICY translations_propia ON "translations" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "translations" ADD CONSTRAINT "translations_language_check" CHECK ("language" ~ '^[a-z]{2}(-[A-Z]{2})?$');
ALTER TABLE "translations" ADD CONSTRAINT "translations_value_check" CHECK (length("value") BETWEEN 1 AND 20000);
ALTER TABLE "translations" ADD CONSTRAINT "translations_entity_type_check" CHECK ("entity_type" ~ '^[a-z_]{1,40}$');
ALTER TABLE "translations" ADD CONSTRAINT "translations_field_check" CHECK (length("field") BETWEEN 1 AND 80);

-- El idioma en el que compró cada cliente, para escribirle en él los correos de su pedido.
ALTER TABLE "orders" ADD COLUMN "language" TEXT;
ALTER TABLE "orders" ADD CONSTRAINT "orders_language_check" CHECK ("language" IS NULL OR "language" ~ '^[a-z]{2}(-[A-Z]{2})?$');
