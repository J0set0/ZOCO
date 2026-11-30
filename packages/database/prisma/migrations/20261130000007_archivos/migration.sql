-- ZOCO · Migración 7: fotos de producto, archivos que se venden para descargar y sus enlaces de descarga.

-- Un archivo se apunta antes de subirlo y queda pendiente hasta que llega entero y se comprueba qué es de verdad.
ALTER TABLE "assets" ADD COLUMN "uploaded_at" TIMESTAMPTZ(6);
UPDATE "assets" SET "uploaded_at" = "created_at" WHERE "checksum_sha256" <> '';

-- Una variante digital tiene un solo archivo para descargar (al cambiarlo, quien ya compró se lleva la versión nueva).
DROP INDEX "digital_files_variant_id_idx";
CREATE UNIQUE INDEX "digital_files_variant_id_key" ON "digital_files" ("variant_id");
-- Cada producto comprado da un solo enlace por archivo.
CREATE UNIQUE INDEX "download_grants_order_item_id_digital_file_id_key" ON "download_grants" ("order_item_id", "digital_file_id");
ALTER TABLE "digital_files" ADD CONSTRAINT "digital_files_download_limit_positivo" CHECK ("download_limit" IS NULL OR "download_limit" BETWEEN 1 AND 1000);
ALTER TABLE "digital_files" ADD CONSTRAINT "digital_files_expires_days_positivo" CHECK ("expires_days" IS NULL OR "expires_days" BETWEEN 1 AND 3650);

-- Quien descarga no ha entrado en ningún sitio. La operación de descargar pertenece a un usuario aparte (zoco_descargas), que solo
-- puede leer los enlaces, sus archivos y sumar descargas. La aplicación no puede leer los enlaces de otras organizaciones: solo pedir esto.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'zoco_descargas') THEN
    CREATE ROLE zoco_descargas NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END $$;
GRANT USAGE ON SCHEMA public TO zoco_descargas;
GRANT SELECT ON "download_grants", "digital_files", "assets" TO zoco_descargas;
GRANT UPDATE ("downloads_count", "updated_at") ON "download_grants" TO zoco_descargas;
CREATE POLICY descargas_leer ON "download_grants" FOR SELECT TO zoco_descargas USING (true);
CREATE POLICY descargas_sumar ON "download_grants" FOR UPDATE TO zoco_descargas USING (true) WITH CHECK (true);
CREATE POLICY descargas_leer ON "digital_files" FOR SELECT TO zoco_descargas USING (true);
CREATE POLICY descargas_leer ON "assets" FOR SELECT TO zoco_descargas USING (true);

-- Descargar con un enlace. Quien descarga no ha entrado en ningún sitio, así que la aplicación no puede leer los enlaces con
-- consultas normales: solo puede pedir esta operación, que busca el enlace por su huella (nunca se guarda el enlace), comprueba
-- que sigue valiendo, suma la descarga y devuelve qué archivo servir. Si no vale, dice por qué y no suma nada.
CREATE FUNCTION descarga_gastar(p_tienda uuid, p_huella text)
  RETURNS TABLE (estado text, organization_id uuid, store_id uuid, storage_key text, file_name text, mime_type text, byte_size bigint)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS
$$
DECLARE g record;
BEGIN
  SELECT dg."id", dg."organization_id", dg."store_id", dg."downloads_count", dg."download_limit", dg."expires_at", dg."revoked_at",
         a."storage_key", df."name", a."mime_type", a."byte_size", a."uploaded_at", a."deleted_at"
    INTO g
    FROM "download_grants" dg
    JOIN "digital_files" df ON df."id" = dg."digital_file_id"
    JOIN "assets" a ON a."id" = df."asset_id"
   WHERE dg."token_hash" = p_huella AND dg."store_id" = p_tienda
   FOR UPDATE OF dg;
  IF NOT FOUND THEN RETURN; END IF;
  IF g."revoked_at" IS NOT NULL THEN estado := 'anulado';
  ELSIF g."expires_at" IS NOT NULL AND g."expires_at" <= now() THEN estado := 'caducado';
  ELSIF g."download_limit" IS NOT NULL AND g."downloads_count" >= g."download_limit" THEN estado := 'agotado';
  ELSIF g."uploaded_at" IS NULL OR g."deleted_at" IS NOT NULL THEN estado := 'sin_archivo';
  ELSE
    estado := 'ok';
    UPDATE "download_grants" SET "downloads_count" = "downloads_count" + 1, "updated_at" = now() WHERE "id" = g."id";
  END IF;
  organization_id := g."organization_id"; store_id := g."store_id"; storage_key := g."storage_key";
  file_name := g."name"; mime_type := g."mime_type"; byte_size := g."byte_size";
  RETURN NEXT;
END
$$;
ALTER FUNCTION descarga_gastar(uuid, text) OWNER TO zoco_descargas;
REVOKE ALL ON FUNCTION descarga_gastar(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION descarga_gastar(uuid, text) TO zoco_app;
