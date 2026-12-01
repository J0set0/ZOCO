-- ZOCO · Migración 15: dominios propios de las tiendas.

-- Quien visita tienda.com no ha entrado en ningún sitio: para saber qué tienda pintar se pregunta a una operación del usuario aparte
-- de lo público (zoco_escaparate), que solo responde de qué tienda es un dominio comprobado y cuál es su dominio principal.
-- Otra operación dice si un dominio ya está en alguna tienda (de cualquier organización) sin decir en cuál.
GRANT SELECT ("id", "store_id", "hostname", "is_primary", "verified_at") ON "store_domains" TO zoco_escaparate;
CREATE POLICY escaparate_leer_dominios ON "store_domains" FOR SELECT TO zoco_escaparate USING (true);

CREATE FUNCTION tienda_por_dominio(p_dominio citext)
  RETURNS TABLE (store_id uuid, principal citext)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
$$
  SELECT d."store_id",
         (SELECT p."hostname" FROM "store_domains" p WHERE p."store_id" = d."store_id" AND p."is_primary" AND p."verified_at" IS NOT NULL LIMIT 1)
  FROM "store_domains" d JOIN "stores" s ON s."id" = d."store_id"
  WHERE d."hostname" = p_dominio AND d."verified_at" IS NOT NULL AND s."deleted_at" IS NULL AND s."status" = 'published'
$$;
ALTER FUNCTION tienda_por_dominio(citext) OWNER TO zoco_escaparate;
REVOKE ALL ON FUNCTION tienda_por_dominio(citext) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tienda_por_dominio(citext) TO zoco_app;

CREATE FUNCTION dominio_en_uso(p_dominio citext)
  RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
$$ SELECT EXISTS (SELECT 1 FROM "store_domains" WHERE "hostname" = p_dominio) $$;
ALTER FUNCTION dominio_en_uso(citext) OWNER TO zoco_escaparate;
REVOKE ALL ON FUNCTION dominio_en_uso(citext) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION dominio_en_uso(citext) TO zoco_app;

-- Solo nombres de dominio en minúsculas y en ASCII (los que llevan tildes se guardan como «xn--…»).
ALTER TABLE "store_domains" ADD CONSTRAINT "store_domains_hostname_check" CHECK ("hostname" ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' AND length("hostname") <= 253);
