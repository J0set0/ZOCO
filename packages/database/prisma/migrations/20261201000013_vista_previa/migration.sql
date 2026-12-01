-- ZOCO · Migración 13: anular los enlaces de vista previa de una tienda.

-- Los enlaces privados para ver una tienda sin publicar van firmados y no se guardan. Para anularlos se apunta desde cuándo valen:
-- los dados antes de esa fecha dejan de funcionar todos a la vez.
ALTER TABLE "store_settings" ADD COLUMN "previews_valid_from" TIMESTAMPTZ(6);
