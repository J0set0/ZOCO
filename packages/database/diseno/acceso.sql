-- ───────────────────────── Entrada al programa: personas, sesiones y enlaces de un solo uso ─────────────────────────
-- La aplicación (zoco_app) no puede leer contraseñas ni claves de sesión, ni crear personas por su cuenta.
-- Todo eso pasa por las funciones «acceso_…», que pertenecen a un usuario aparte (zoco_acceso) que
-- solo tiene permiso sobre estas tablas. Así, un fallo en una consulta de la aplicación no expone contraseñas.

DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'zoco_acceso') THEN
    CREATE ROLE zoco_acceso NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END $$;
GRANT USAGE ON SCHEMA public TO zoco_acceso;
GRANT SELECT, INSERT, UPDATE ON "users" TO zoco_acceso;
GRANT SELECT, INSERT, UPDATE, DELETE ON "sessions", "user_tokens" TO zoco_acceso;

-- Personas: cada una se ve a sí misma y a quienes comparten su organización. Nunca la contraseña.
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "users" FORCE ROW LEVEL SECURITY;
REVOKE ALL ON "users" FROM zoco_app;
GRANT SELECT ("id", "email", "name", "is_active", "email_verified_at", "last_login_at", "mfa_enabled_at", "created_at", "updated_at") ON "users" TO zoco_app;
GRANT UPDATE ("name", "updated_at") ON "users" TO zoco_app;
CREATE POLICY usuarios_ver ON "users" FOR SELECT TO zoco_app USING (
  "id" = app_user_id()
  OR EXISTS (SELECT 1 FROM "memberships" m WHERE m."user_id" = "users"."id" AND m."organization_id" = app_organization_id())
);
CREATE POLICY usuarios_cambiar ON "users" FOR UPDATE TO zoco_app
  USING ("id" = app_user_id()) WITH CHECK ("id" = app_user_id());
CREATE POLICY acceso_total ON "users" TO zoco_acceso USING (true) WITH CHECK (true);

-- Sesiones: cada persona ve y cierra las suyas, pero no puede leer la huella de la clave ni crear sesiones.
REVOKE ALL ON "sessions" FROM zoco_app;
GRANT SELECT ("id", "user_id", "active_organization_id", "ip", "user_agent", "mfa_verified_at", "last_seen_at", "expires_at", "revoked_at", "created_at") ON "sessions" TO zoco_app;
GRANT UPDATE ("active_organization_id", "revoked_at") ON "sessions" TO zoco_app;
CREATE POLICY acceso_total ON "sessions" TO zoco_acceso USING (true) WITH CHECK (true);
CREATE POLICY acceso_total ON "user_tokens" TO zoco_acceso USING (true) WITH CHECK (true);

-- Busca a una persona por su correo para comprobar su contraseña al entrar.
CREATE FUNCTION acceso_usuario_por_correo(p_correo citext)
  RETURNS TABLE (id uuid, password_hash text, is_active boolean, mfa_secret text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
  $$ SELECT u."id", u."password_hash", u."is_active", u."mfa_secret" FROM "users" u WHERE u."email" = p_correo $$;

-- Da de alta a una persona (al aceptar una invitación o al crear la primera organización).
CREATE FUNCTION acceso_registrar_usuario(p_correo citext, p_nombre text, p_hash text)
  RETURNS uuid
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$ INSERT INTO "users" ("email", "name", "password_hash") VALUES (p_correo, p_nombre, p_hash) RETURNING "id" $$;

-- Abre una sesión. Recibe la huella de la clave, nunca la clave.
CREATE FUNCTION acceso_abrir_sesion(p_usuario uuid, p_huella text, p_caduca timestamptz, p_ip inet, p_navegador text)
  RETURNS uuid
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$
    WITH nueva AS (
      INSERT INTO "sessions" ("user_id", "token_hash", "expires_at", "ip", "user_agent")
      VALUES (p_usuario, p_huella, p_caduca, p_ip, p_navegador) RETURNING "id"
    ), marca AS (
      UPDATE "users" SET "last_login_at" = now() WHERE "id" = p_usuario
    )
    SELECT "id" FROM nueva
  $$;

-- Devuelve la sesión de una huella, solo si sigue viva: ni caducada, ni cerrada, ni de una persona desactivada.
CREATE FUNCTION acceso_sesion(p_huella text)
  RETURNS TABLE (id uuid, user_id uuid, active_organization_id uuid, mfa_verified_at timestamptz, expires_at timestamptz)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
  $$
    SELECT s."id", s."user_id", s."active_organization_id", s."mfa_verified_at", s."expires_at"
    FROM "sessions" s JOIN "users" u ON u."id" = s."user_id"
    WHERE s."token_hash" = p_huella AND s."revoked_at" IS NULL AND s."expires_at" > now() AND u."is_active"
  $$;

ALTER FUNCTION acceso_usuario_por_correo(citext) OWNER TO zoco_acceso;
ALTER FUNCTION acceso_registrar_usuario(citext, text, text) OWNER TO zoco_acceso;
ALTER FUNCTION acceso_abrir_sesion(uuid, text, timestamptz, inet, text) OWNER TO zoco_acceso;
ALTER FUNCTION acceso_sesion(text) OWNER TO zoco_acceso;
REVOKE ALL ON FUNCTION acceso_usuario_por_correo(citext), acceso_registrar_usuario(citext, text, text),
  acceso_abrir_sesion(uuid, text, timestamptz, inet, text), acceso_sesion(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION acceso_usuario_por_correo(citext), acceso_registrar_usuario(citext, text, text),
  acceso_abrir_sesion(uuid, text, timestamptz, inet, text), acceso_sesion(text) TO zoco_app;
