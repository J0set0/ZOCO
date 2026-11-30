-- ZOCO · Migración 4: lo que le faltaba a la entrada al programa.
-- Todo son funciones de acceso: la aplicación sigue sin poder leer ni escribir contraseñas, secretos ni huellas
-- con consultas normales; solo puede pedir estas operaciones concretas, una a una.

-- ¿Hay ya alguna persona? Sirve para saber si toca la instalación inicial.
CREATE FUNCTION acceso_hay_personas() RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
  $$ SELECT EXISTS (SELECT 1 FROM "users") $$;

-- Datos de una persona para comprobar su contraseña o su código del doble paso.
CREATE FUNCTION acceso_usuario(p_usuario uuid)
  RETURNS TABLE (id uuid, email citext, name text, password_hash text, is_active boolean, mfa_secret text, mfa_enabled_at timestamptz)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
  $$ SELECT u."id", u."email", u."name", u."password_hash", u."is_active", u."mfa_secret", u."mfa_enabled_at" FROM "users" u WHERE u."id" = p_usuario $$;

-- Cambia la contraseña y cierra todas las sesiones de la persona menos, si se indica, la actual.
CREATE FUNCTION acceso_cambiar_clave(p_usuario uuid, p_hash text, p_sesion_que_sigue uuid) RETURNS void
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$
    WITH cambio AS (
      UPDATE "users" SET "password_hash" = p_hash, "updated_at" = now() WHERE "id" = p_usuario
    )
    UPDATE "sessions" SET "revoked_at" = now()
    WHERE "user_id" = p_usuario AND "revoked_at" IS NULL AND ("id" IS DISTINCT FROM p_sesion_que_sigue)
  $$;

-- Sesiones: dar por pasado el doble paso y alargar la caducidad mientras se usa (con un tope de 7 días desde que se abrió).
CREATE FUNCTION acceso_sesion_verificada(p_sesion uuid) RETURNS void
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$ UPDATE "sessions" SET "mfa_verified_at" = now() WHERE "id" = p_sesion AND "revoked_at" IS NULL $$;

CREATE FUNCTION acceso_tocar_sesion(p_sesion uuid, p_caduca timestamptz) RETURNS void
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$
    UPDATE "sessions" SET "last_seen_at" = now(), "expires_at" = LEAST(p_caduca, "created_at" + interval '7 days')
    WHERE "id" = p_sesion AND "revoked_at" IS NULL
  $$;

-- Enlaces de un solo uso (cambiar la contraseña, confirmar el correo). Se guarda la huella, nunca el enlace.
CREATE FUNCTION acceso_crear_enlace(p_usuario uuid, p_proposito token_purpose, p_huella text, p_caduca timestamptz) RETURNS void
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$
    WITH viejos AS (
      DELETE FROM "user_tokens" WHERE "user_id" = p_usuario AND "purpose" = p_proposito
    )
    INSERT INTO "user_tokens" ("user_id", "purpose", "token_hash", "expires_at") VALUES (p_usuario, p_proposito, p_huella, p_caduca)
  $$;

-- Gasta un enlace: solo vale una vez, si no ha caducado y si la persona sigue activa. Devuelve de quién era.
CREATE FUNCTION acceso_usar_enlace(p_huella text, p_proposito token_purpose) RETURNS uuid
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$
    UPDATE "user_tokens" t SET "used_at" = now()
    FROM "users" u
    WHERE t."token_hash" = p_huella AND t."purpose" = p_proposito AND t."used_at" IS NULL AND t."expires_at" > now()
      AND u."id" = t."user_id" AND u."is_active"
    RETURNING t."user_id"
  $$;

CREATE FUNCTION acceso_confirmar_correo(p_usuario uuid) RETURNS void
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$ UPDATE "users" SET "email_verified_at" = COALESCE("email_verified_at", now()) WHERE "id" = p_usuario $$;

-- Doble paso: guardar el secreto (ya cifrado por la aplicación), activarlo al confirmar el primer código y quitarlo.
CREATE FUNCTION acceso_guardar_doble_paso(p_usuario uuid, p_secreto_cifrado text) RETURNS void
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$ UPDATE "users" SET "mfa_secret" = p_secreto_cifrado, "mfa_enabled_at" = NULL, "updated_at" = now() WHERE "id" = p_usuario $$;

CREATE FUNCTION acceso_activar_doble_paso(p_usuario uuid) RETURNS void
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$ UPDATE "users" SET "mfa_enabled_at" = now(), "updated_at" = now() WHERE "id" = p_usuario AND "mfa_secret" IS NOT NULL $$;

CREATE FUNCTION acceso_quitar_doble_paso(p_usuario uuid) RETURNS void
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$
    WITH codigos AS (
      DELETE FROM "mfa_recovery_codes" WHERE "user_id" = p_usuario
    )
    UPDATE "users" SET "mfa_secret" = NULL, "mfa_enabled_at" = NULL, "updated_at" = now() WHERE "id" = p_usuario
  $$;

-- Los códigos de rescate son de la persona, pero se gastan al entrar, antes de que la sesión esté completa.
GRANT SELECT, INSERT, UPDATE, DELETE ON "mfa_recovery_codes" TO zoco_acceso;
CREATE POLICY acceso_total ON "mfa_recovery_codes" TO zoco_acceso USING (true) WITH CHECK (true);

CREATE FUNCTION acceso_gastar_codigo_de_rescate(p_usuario uuid, p_huella text) RETURNS boolean
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$
    WITH gastado AS (
      UPDATE "mfa_recovery_codes" SET "used_at" = now()
      WHERE "user_id" = p_usuario AND "code_hash" = p_huella AND "used_at" IS NULL
      RETURNING 1
    )
    SELECT EXISTS (SELECT 1 FROM gastado)
  $$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'acceso_hay_personas()', 'acceso_usuario(uuid)', 'acceso_cambiar_clave(uuid, text, uuid)', 'acceso_sesion_verificada(uuid)',
    'acceso_tocar_sesion(uuid, timestamptz)', 'acceso_crear_enlace(uuid, token_purpose, text, timestamptz)',
    'acceso_usar_enlace(text, token_purpose)', 'acceso_confirmar_correo(uuid)', 'acceso_guardar_doble_paso(uuid, text)',
    'acceso_activar_doble_paso(uuid)', 'acceso_quitar_doble_paso(uuid)', 'acceso_gastar_codigo_de_rescate(uuid, text)'
  ] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO zoco_acceso', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO zoco_app', f);
  END LOOP;
END $$;

-- Los permisos de cada rol: hasta ahora la aplicación podía cambiar los de los roles de sistema. Ya no.
-- Se ven los de los roles que se pueden ver, y solo se cambian los de los roles propios de la organización.
ALTER TABLE "role_permissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "role_permissions" FORCE ROW LEVEL SECURITY;
REVOKE UPDATE ON "role_permissions" FROM zoco_app;
CREATE POLICY permisos_de_rol_ver ON "role_permissions" FOR SELECT TO zoco_app
  USING (EXISTS (SELECT 1 FROM "roles" r WHERE r."id" = "role_id"));
CREATE POLICY permisos_de_rol_dar ON "role_permissions" FOR INSERT TO zoco_app
  WITH CHECK (EXISTS (SELECT 1 FROM "roles" r WHERE r."id" = "role_id" AND r."organization_id" = app_organization_id()));
CREATE POLICY permisos_de_rol_quitar ON "role_permissions" FOR DELETE TO zoco_app
  USING (EXISTS (SELECT 1 FROM "roles" r WHERE r."id" = "role_id" AND r."organization_id" = app_organization_id()));
