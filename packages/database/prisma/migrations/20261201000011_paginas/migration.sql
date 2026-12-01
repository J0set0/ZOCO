-- ZOCO · Migración 11: las páginas propias de cada tienda y sus versiones.

-- Una página («Sobre nosotros», «Envíos y devoluciones»…) guarda su contenido en versiones que no se cambian nunca: cada vez
-- que se guarda se crea otra. Lo que ve el público es la versión publicada.
-- CreateEnum
CREATE TYPE "page_kind" AS ENUM ('home', 'product', 'category', 'cart', 'checkout', 'account', 'legal', 'custom', 'not_found');

-- CreateEnum
CREATE TYPE "page_status" AS ENUM ('draft', 'published');

-- CreateTable
CREATE TABLE "pages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "published_version_id" UUID,
    "kind" "page_kind" NOT NULL DEFAULT 'custom',
    "slug" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'es',
    "title" TEXT NOT NULL,
    "status" "page_status" NOT NULL DEFAULT 'draft',
    "seo_title" TEXT,
    "seo_description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "page_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "page_id" UUID NOT NULL,
    "created_by_id" UUID,
    "version" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "format_version" TEXT NOT NULL DEFAULT '1.0',
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pages_organization_id_idx" ON "pages"("organization_id");

-- CreateIndex
CREATE INDEX "pages_published_version_id_idx" ON "pages"("published_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "pages_store_id_language_slug_key" ON "pages"("store_id", "language", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "pages_id_store_id_key" ON "pages"("id", "store_id");

-- CreateIndex
CREATE INDEX "page_versions_organization_id_idx" ON "page_versions"("organization_id");

-- CreateIndex
CREATE INDEX "page_versions_store_id_idx" ON "page_versions"("store_id");

-- CreateIndex
CREATE INDEX "page_versions_created_by_id_idx" ON "page_versions"("created_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "page_versions_page_id_version_key" ON "page_versions"("page_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "page_versions_id_store_id_key" ON "page_versions"("id", "store_id");

-- AddForeignKey
ALTER TABLE "pages" ADD CONSTRAINT "pages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pages" ADD CONSTRAINT "pages_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pages" ADD CONSTRAINT "pages_published_version_id_store_id_fkey" FOREIGN KEY ("published_version_id", "store_id") REFERENCES "page_versions"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_versions" ADD CONSTRAINT "page_versions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_versions" ADD CONSTRAINT "page_versions_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_versions" ADD CONSTRAINT "page_versions_page_id_store_id_fkey" FOREIGN KEY ("page_id", "store_id") REFERENCES "pages"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "page_versions" ADD CONSTRAINT "page_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Dirección y título razonables.
ALTER TABLE "pages" ADD CONSTRAINT "pages_slug_check" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length("slug") <= 80);
ALTER TABLE "pages" ADD CONSTRAINT "pages_title_check" CHECK (length(btrim("title")) BETWEEN 1 AND 120);

-- pages · Páginas de cada tienda: portada, producto, categoría, carrito, pago, legales y las propias
ALTER TABLE "pages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pages" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "pages" TO zoco_app;
CREATE POLICY pages_propia ON "pages" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- page_versions · Cada versión guardada de una página, en el formato propio de plantillas. No se cambian: se crea otra
ALTER TABLE "page_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "page_versions" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON "page_versions" TO zoco_app;
CREATE POLICY page_versions_ver ON "page_versions" FOR SELECT TO zoco_app USING ("organization_id" = app_organization_id());
CREATE POLICY page_versions_anotar ON "page_versions" FOR INSERT TO zoco_app WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "page_versions" ADD CONSTRAINT "page_versions_version_positivo" CHECK ("version" > 0);
