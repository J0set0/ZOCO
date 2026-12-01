-- ZOCO · Migración 18: el borrador del constructor visual.
-- Lo que se cambia en el constructor (secciones de la portada, sus textos y fotos, colores y letras) se guarda primero como
-- borrador: lo ve la vista previa, no el público. Al publicarlo pasa a «design_tokens» y el borrador se vacía.
ALTER TABLE "themes" ADD COLUMN "draft_tokens" JSONB,
ADD COLUMN "draft_updated_at" TIMESTAMPTZ(6);
ALTER TABLE "themes" ADD CONSTRAINT "themes_draft_tokens_check" CHECK ("draft_tokens" IS NULL OR jsonb_typeof("draft_tokens") = 'object');
ALTER TABLE "themes" ADD CONSTRAINT "themes_draft_updated_at_check" CHECK (("draft_tokens" IS NULL) = ("draft_updated_at" IS NULL));
