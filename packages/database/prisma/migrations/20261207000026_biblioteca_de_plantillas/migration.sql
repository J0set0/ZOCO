-- ZOCO · Migración 26: la biblioteca de plantillas.
--
-- Una plantilla de la biblioteca es un aspecto guardado con nombre: la plantilla de serie de la que parte y lo que se ha cambiado
-- sobre ella (colores, letras, botones, animaciones, textos y secciones de la portada). Es de la organización, no de una tienda.
-- Cada vez que se guarda queda una versión nueva; las anteriores no se tocan. Las fotos y el logotipo no van en la plantilla.
-- Cada tema de una tienda apunta de qué plantilla de la biblioteca salió y qué versión lleva puesta.
-- Una plantilla también puede venir de un archivo (una plantilla de ZOCO exportada, un tema de Shopify o una web): entonces se
-- guarda de dónde vino, con qué derecho se usa y qué se entendió de ella. De esos archivos solo se leen datos: nada se ejecuta.

-- AlterTable
ALTER TABLE "themes" ADD COLUMN     "library_template_id" UUID,
ADD COLUMN     "library_version" INTEGER;

-- CreateTable
CREATE TABLE "library_templates" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "created_by_id" UUID,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "base_key" TEXT NOT NULL,
    "origin" TEXT NOT NULL DEFAULT 'own',
    "source" TEXT,
    "license" TEXT,
    "import_report" JSONB,
    "current_version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "library_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_template_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "template_id" UUID NOT NULL,
    "created_by_id" UUID,
    "number" INTEGER NOT NULL,
    "design" JSONB NOT NULL DEFAULT '{}',
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "library_template_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "library_templates_organization_id_idx" ON "library_templates"("organization_id");

-- CreateIndex
CREATE INDEX "library_templates_created_by_id_idx" ON "library_templates"("created_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "library_templates_id_organization_id_key" ON "library_templates"("id", "organization_id");

-- CreateIndex
CREATE INDEX "library_template_versions_organization_id_idx" ON "library_template_versions"("organization_id");

-- CreateIndex
CREATE INDEX "library_template_versions_created_by_id_idx" ON "library_template_versions"("created_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "library_template_versions_template_id_number_key" ON "library_template_versions"("template_id", "number");

-- CreateIndex
CREATE INDEX "themes_library_template_id_idx" ON "themes"("library_template_id");

-- AddForeignKey
ALTER TABLE "themes" ADD CONSTRAINT "themes_library_template_id_organization_id_fkey" FOREIGN KEY ("library_template_id", "organization_id") REFERENCES "library_templates"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_templates" ADD CONSTRAINT "library_templates_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_templates" ADD CONSTRAINT "library_templates_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_template_versions" ADD CONSTRAINT "library_template_versions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_template_versions" ADD CONSTRAINT "library_template_versions_template_id_organization_id_fkey" FOREIGN KEY ("template_id", "organization_id") REFERENCES "library_templates"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_template_versions" ADD CONSTRAINT "library_template_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- library_templates · La biblioteca de plantillas de la organización: un aspecto guardado con nombre, para usarlo en cualquier tienda
ALTER TABLE "library_templates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "library_templates" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "library_templates" TO zoco_app;
CREATE POLICY library_templates_propia ON "library_templates" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "library_templates" ADD CONSTRAINT "library_templates_origin_check" CHECK ("origin" IN ('own', 'imported', 'ai'));
ALTER TABLE "library_templates" ADD CONSTRAINT "library_templates_name_check" CHECK (length("name") BETWEEN 1 AND 80);
ALTER TABLE "library_templates" ADD CONSTRAINT "library_templates_version_check" CHECK ("current_version" >= 1);

-- library_template_versions · Cada versión guardada de una plantilla de la biblioteca. No se cambian: se añade otra
ALTER TABLE "library_template_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "library_template_versions" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "library_template_versions" TO zoco_app;
CREATE POLICY library_template_versions_propia ON "library_template_versions" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "library_template_versions" ADD CONSTRAINT "library_template_versions_number_check" CHECK ("number" >= 1);

-- Las versiones no se cambian: la aplicación solo puede leerlas, añadirlas y borrarlas (al borrar la plantilla o al podar las más antiguas).
REVOKE UPDATE ON "library_template_versions" FROM zoco_app;
ALTER TABLE "themes" ADD CONSTRAINT "themes_library_version_check" CHECK ("library_version" IS NULL OR "library_version" >= 1);
