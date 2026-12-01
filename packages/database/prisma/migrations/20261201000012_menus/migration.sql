-- ZOCO · Migración 12: los menús de cada tienda.

-- Cada tienda puede tener dos menús propios: el de arriba («principal») y el del pie («pie»). Si no tiene, la tienda pinta
-- los de siempre (las categorías). Cada enlace lleva a una página, un producto, una categoría o una dirección.
-- CreateEnum
CREATE TYPE "link_kind" AS ENUM ('page', 'product', 'category', 'url');

-- CreateTable
CREATE TABLE "navigation_menus" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "navigation_menus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "navigation_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "menu_id" UUID NOT NULL,
    "parent_id" UUID,
    "page_id" UUID,
    "product_id" UUID,
    "category_id" UUID,
    "label" TEXT NOT NULL,
    "link_kind" "link_kind" NOT NULL,
    "url" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "navigation_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "navigation_menus_organization_id_idx" ON "navigation_menus"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "navigation_menus_store_id_key_key" ON "navigation_menus"("store_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "navigation_menus_id_store_id_key" ON "navigation_menus"("id", "store_id");

-- CreateIndex
CREATE INDEX "navigation_items_organization_id_idx" ON "navigation_items"("organization_id");

-- CreateIndex
CREATE INDEX "navigation_items_store_id_idx" ON "navigation_items"("store_id");

-- CreateIndex
CREATE INDEX "navigation_items_menu_id_idx" ON "navigation_items"("menu_id");

-- CreateIndex
CREATE INDEX "navigation_items_parent_id_idx" ON "navigation_items"("parent_id");

-- CreateIndex
CREATE INDEX "navigation_items_page_id_idx" ON "navigation_items"("page_id");

-- CreateIndex
CREATE INDEX "navigation_items_product_id_idx" ON "navigation_items"("product_id");

-- CreateIndex
CREATE INDEX "navigation_items_category_id_idx" ON "navigation_items"("category_id");

-- CreateIndex
CREATE UNIQUE INDEX "navigation_items_id_store_id_key" ON "navigation_items"("id", "store_id");

-- AddForeignKey
ALTER TABLE "navigation_menus" ADD CONSTRAINT "navigation_menus_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "navigation_menus" ADD CONSTRAINT "navigation_menus_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "navigation_items" ADD CONSTRAINT "navigation_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "navigation_items" ADD CONSTRAINT "navigation_items_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "navigation_items" ADD CONSTRAINT "navigation_items_menu_id_store_id_fkey" FOREIGN KEY ("menu_id", "store_id") REFERENCES "navigation_menus"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "navigation_items" ADD CONSTRAINT "navigation_items_parent_id_store_id_fkey" FOREIGN KEY ("parent_id", "store_id") REFERENCES "navigation_items"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "navigation_items" ADD CONSTRAINT "navigation_items_page_id_store_id_fkey" FOREIGN KEY ("page_id", "store_id") REFERENCES "pages"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "navigation_items" ADD CONSTRAINT "navigation_items_product_id_store_id_fkey" FOREIGN KEY ("product_id", "store_id") REFERENCES "products"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "navigation_items" ADD CONSTRAINT "navigation_items_category_id_store_id_fkey" FOREIGN KEY ("category_id", "store_id") REFERENCES "product_categories"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Solo los dos menús que pinta la tienda, con nombre razonable.
ALTER TABLE "navigation_menus" ADD CONSTRAINT "navigation_menus_key_check" CHECK ("key" IN ('principal', 'pie'));
ALTER TABLE "navigation_menus" ADD CONSTRAINT "navigation_menus_name_check" CHECK (length(btrim("name")) BETWEEN 1 AND 60);

-- Cada enlace lleva a una sola cosa, y a la que dice su tipo. Las direcciones son de la propia tienda («/…») o seguras («https://…»).
ALTER TABLE "navigation_items" ADD CONSTRAINT "navigation_items_label_check" CHECK (length(btrim("label")) BETWEEN 1 AND 40);
ALTER TABLE "navigation_items" ADD CONSTRAINT "navigation_items_destino_check" CHECK (
  num_nonnulls("page_id", "product_id", "category_id", "url") = 1 AND
  CASE "link_kind" WHEN 'page' THEN "page_id" IS NOT NULL WHEN 'product' THEN "product_id" IS NOT NULL
    WHEN 'category' THEN "category_id" IS NOT NULL ELSE "url" IS NOT NULL END);
ALTER TABLE "navigation_items" ADD CONSTRAINT "navigation_items_url_check" CHECK ("url" IS NULL OR (length("url") <= 300 AND ("url" ~ '^https://[^\s<>"]+$' OR "url" ~ '^/([A-Za-z0-9_?=&.%-][A-Za-z0-9/_?=&.%-]*)?$')));
ALTER TABLE "navigation_items" ADD CONSTRAINT "navigation_items_position_check" CHECK ("position" >= 0);

-- navigation_menus · Menús de la tienda: el principal y el del pie
ALTER TABLE "navigation_menus" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "navigation_menus" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "navigation_menus" TO zoco_app;
CREATE POLICY navigation_menus_propia ON "navigation_menus" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- navigation_items · Enlaces de cada menú, que pueden ir unos dentro de otros
ALTER TABLE "navigation_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "navigation_items" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "navigation_items" TO zoco_app;
CREATE POLICY navigation_items_propia ON "navigation_items" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
