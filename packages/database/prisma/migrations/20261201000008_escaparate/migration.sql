-- ZOCO · Migración 8: la tienda pública.

-- Quien visita una tienda no ha entrado en ningún sitio, así que la aplicación no sabe de qué organización es la tienda que pide.
-- Solo puede preguntárselo a esta operación, que pertenece a un usuario aparte (zoco_escaparate) que solo puede leer las tiendas,
-- y que responde únicamente de qué organización es una tienda y si está publicada. Con eso, el resto de lecturas se hacen como
-- siempre, dentro de esa organización y con su separación de siempre.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'zoco_escaparate') THEN
    CREATE ROLE zoco_escaparate NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END $$;
GRANT USAGE ON SCHEMA public TO zoco_escaparate;
GRANT SELECT ("id", "organization_id", "status", "deleted_at") ON "stores" TO zoco_escaparate;
CREATE POLICY escaparate_leer ON "stores" FOR SELECT TO zoco_escaparate USING (true);

CREATE FUNCTION tienda_publica(p_tienda uuid)
  RETURNS TABLE (organization_id uuid, publicada boolean)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
$$
  SELECT s."organization_id", s."status" = 'published' FROM "stores" s WHERE s."id" = p_tienda AND s."deleted_at" IS NULL
$$;
ALTER FUNCTION tienda_publica(uuid) OWNER TO zoco_escaparate;
REVOKE ALL ON FUNCTION tienda_publica(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tienda_publica(uuid) TO zoco_app;
