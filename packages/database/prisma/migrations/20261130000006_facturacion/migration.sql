-- ZOCO · Migración 6: los datos fiscales con los que se factura.
-- La organización guarda sus datos fiscales (razón social, NIF, domicilio). Cada tienda guarda su prefijo de facturas y, si los
-- necesita, unos datos fiscales propios que sustituyen a los de la organización. Las facturas ya emitidas guardan su propia copia
-- de estos datos, así que cambiarlos después no altera ninguna factura.
ALTER TABLE "organizations" ADD COLUMN "billing" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "store_settings" ADD COLUMN "billing" JSONB NOT NULL DEFAULT '{}';

-- Por qué se emite una factura rectificativa (anulación de la venta, devolución de productos…). Va escrito en la propia factura.
ALTER TABLE "invoices" ADD COLUMN "reason" TEXT;
