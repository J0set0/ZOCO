// ZOCO · Actualizar el programa desde el panel (Configuración › Actualizaciones).
//
// La API no es administradora del servidor y no puede actualizarse a sí misma. Hace tres cosas, y ninguna más:
//   · mirar en el repositorio del programa (su «origin» de GitHub) si hay versión nueva, y decir cuál y qué trae;
//   · dejar un aviso —un archivo vacío, siempre el mismo, sin nada que venga de la web— para que el servidor actualice;
//   · leer el archivo en el que el servidor apunta cómo va la actualización y cómo terminó.
// Quien actualiza de verdad es «actualizar.sh», la misma orden que se escribe a mano en el servidor: para ZOCO, hace una copia,
// baja lo nuevo, lo compila y, si algo falla, vuelve atrás sola.
import { execFile } from "node:child_process";
import { readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { Inject, Injectable } from "@nestjs/common";
import { AccesoServicio, type Origen } from "../acceso/acceso.servicio.js";
import { CONFIGURACION, type Configuracion } from "../configuracion.js";
// Aquí solo llega una persona que ha entrado con su sesión: nunca un programa con una clave de la API.
import type { Persona as Quien } from "../nucleo/acceso.js";
import { anotar } from "../nucleo/comun.js";
import { choca, sinPermiso, sinServicio } from "../nucleo/errores.js";
import { Bd, Limites, TOPES } from "../nucleo/servicios.js";
import { z } from "../nucleo/validar.js";

const lanzar = promisify(execFile);

/** Lo que el servidor apunta de cada actualización. Lo escribe «actualizar.sh»; aquí solo se lee, y se lee con desconfianza. */
const Apunte = z.object({
  state: z.enum(["running", "done", "failed", "unchanged"]),
  step: z.number().int().min(1).max(5),
  steps: z.literal(5),
  message: z.string().max(2000).nullable(),
  origin: z.enum(["panel", "terminal"]),
  versionBefore: z.string().max(80).nullable(),
  versionAfter: z.string().max(80).nullable(),
  startedAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
});
type Apunte = z.infer<typeof Apunte>;

export interface Cambio { id: string; title: string; date: string }
export interface Actualizaciones {
  /** Si esta instalación se puede actualizar desde el panel. Si no, «reason» dice por qué. */
  available: boolean;
  reason: "sin_instalador" | "sin_repositorio" | null;
  installed: { version: string; commit: string | null; date: string | null };
  /** Lo que hay en GitHub y aún no está instalado, según la última vez que se miró. */
  pending: { count: number; version: string | null; changes: Cambio[] } | null;
  /** Cuándo se miró en GitHub por última vez. */
  checkedAt: string | null;
  /** La actualización en marcha o la última que hubo. */
  run: (Apunte & { detail: string | null }) | null;
  /** Se ha pedido una actualización y el servidor todavía no ha empezado. */
  requestedAt: string | null;
}

/** Una actualización que lleva más de este rato sin dar señales se da por interrumpida (compilar tarda como mucho un cuarto de hora). */
const SIN_SENALES = 60 * 60_000;
const CAMBIOS_A_LA_VISTA = 30;
/** Un aviso que el servidor no ha recogido en este rato se retira: así no se actualiza por sorpresa horas después de pedirlo. */
const AVISO_CADUCA = 15 * 60_000;

@Injectable()
export class ActualizacionesServicio {
  constructor(
    private readonly bd: Bd,
    private readonly limites: Limites,
    private readonly acceso: AccesoServicio,
    @Inject(CONFIGURACION) private readonly cfg: Configuracion,
  ) {}

  private get raiz(): string { return this.cfg.actualizaciones.raiz; }

  /** Lanza git en la carpeta del programa. Nunca con nada que venga de la web: las órdenes son fijas. */
  private async git(orden: string[], milisegundos = 10_000): Promise<string> {
    const { stdout } = await lanzar("git", ["-C", this.raiz, ...orden], {
      timeout: milisegundos, maxBuffer: 1024 * 1024,
      // Sin preguntas por teclado: si GitHub pidiera usuario y contraseña, falla en vez de quedarse esperando.
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" },
    });
    return stdout.trim();
  }

  private async exigirAdministrador(quien: Quien): Promise<void> {
    if (!(await this.acceso.administraLaInstalacion(quien.usuarioId)))
      throw sinPermiso("Solo quien administra la instalación (la persona propietaria de la primera organización) puede actualizar ZOCO.");
  }

  private async rama(): Promise<string> { return this.git(["rev-parse", "--abbrev-ref", "HEAD"]); }

  private async porQueNo(): Promise<Actualizaciones["reason"]> {
    const { solicitud, estado } = this.cfg.actualizaciones;
    if (!solicitud || !estado) return "sin_instalador";
    try {
      if ((await this.git(["rev-parse", "--is-inside-work-tree"])) !== "true") return "sin_repositorio";
      await this.git(["remote", "get-url", "origin"]);
    } catch { return "sin_repositorio"; }
    return null;
  }

  private async instalada(): Promise<Actualizaciones["installed"]> {
    let version = this.cfg.version;
    try { version = (JSON.parse(await readFile(join(this.raiz, "package.json"), "utf8")) as { version: string }).version; } catch { /* vale la de la API */ }
    try {
      const [commit, date] = (await this.git(["log", "-1", "--format=%h%x1f%cI"])).split("\x1f");
      return { version, commit: commit ?? null, date: date ?? null };
    } catch { return { version, commit: null, date: null }; }
  }

  /** Lo que hay en GitHub y no está instalado, sin salir a internet: con lo que se bajó la última vez que se miró. */
  private async pendiente(): Promise<Actualizaciones["pending"]> {
    try {
      const destino = "origin/" + (await this.rama());
      const count = Number(await this.git(["rev-list", "--count", `HEAD..${destino}`]));
      if (!count) return { count: 0, version: null, changes: [] };
      const lineas = (await this.git(["log", `--format=%h%x1f%s%x1f%cI`, "-n", String(CAMBIOS_A_LA_VISTA), `HEAD..${destino}`])).split("\n").filter(Boolean);
      let version: string | null = null;
      try { version = (JSON.parse(await this.git(["show", `${destino}:package.json`])) as { version?: string }).version ?? null; } catch { /* sin número */ }
      return { count, version, changes: lineas.map((l) => { const [id, title, date] = l.split("\x1f"); return { id: id ?? "", title: (title ?? "").slice(0, 300), date: date ?? "" }; }) };
    } catch { return null; }
  }

  private async miradoEl(): Promise<string | null> {
    try { return (await stat(join(await this.git(["rev-parse", "--absolute-git-dir"]), "FETCH_HEAD"))).mtime.toISOString(); } catch { return null; }
  }

  private async apunte(): Promise<Actualizaciones["run"]> {
    const ruta = this.cfg.actualizaciones.estado;
    if (!ruta) return null;
    let leido: Apunte;
    try { leido = Apunte.parse(JSON.parse(await readFile(ruta, "utf8"))); } catch { return null; }
    if (leido.state === "running" && Date.now() - Date.parse(leido.updatedAt) > SIN_SENALES)
      leido = { ...leido, state: "failed", finishedAt: leido.updatedAt, message: "La actualización se quedó a medias (puede que el servidor se reiniciara). Mira cómo está todo en el servidor con «estado.sh» y vuelve a intentarlo." };
    // Si falló, las últimas líneas de lo que falló, para poder enseñárselas a quien ayude: las que apartó el servidor y,
    // si no apartó ninguna, las últimas del registro de la compilación.
    let detail: string | null = null;
    if (leido.state === "failed") {
      for (const archivo of ["actualizacion.motivo", "actualizacion.log"]) {
        try { detail = (await readFile(join(dirname(ruta), archivo), "utf8")).split("\n").slice(-40).join("\n").slice(-4000).trim() || null; } catch { /* no está */ }
        if (detail) break;
      }
    }
    return { ...leido, detail };
  }

  private async pedidaEl(): Promise<string | null> {
    const ruta = this.cfg.actualizaciones.solicitud;
    if (!ruta) return null;
    try {
      const dejado = (await stat(ruta)).mtime;
      if (Date.now() - dejado.getTime() < AVISO_CADUCA) return dejado.toISOString();
      await rm(ruta, { force: true });
    } catch { /* no hay aviso */ }
    return null;
  }

  async ver(quien: Quien): Promise<Actualizaciones> {
    await this.exigirAdministrador(quien);
    const reason = await this.porQueNo();
    const installed = await this.instalada();
    if (reason) return { available: false, reason, installed, pending: null, checkedAt: null, run: null, requestedAt: null };
    const [pending, checkedAt, run, requestedAt] = await Promise.all([this.pendiente(), this.miradoEl(), this.apunte(), this.pedidaEl()]);
    return { available: true, reason: null, installed, pending, checkedAt, run, requestedAt };
  }

  /** Mira en GitHub si hay versión nueva. Solo baja la información: no cambia el programa instalado. */
  async buscar(quien: Quien): Promise<Actualizaciones> {
    await this.exigirAdministrador(quien);
    await this.limites.gastar(TOPES.sistema, "buscar:" + quien.usuarioId);
    await this.exigirDisponible();
    if ((await this.apunte())?.state === "running") throw choca("Hay una actualización en marcha", "Espera a que termine.");
    try { await this.git(["fetch", "--quiet", "origin", await this.rama()], 45_000); }
    catch { throw sinServicio("No se ha podido mirar en GitHub si hay versión nueva. Comprueba que el servidor tiene internet y vuelve a intentarlo."); }
    return this.ver(quien);
  }

  /** Pide al servidor que actualice. Vuelve a pedir la contraseña: es lo más delicado que se puede hacer desde el panel. */
  async pedir(quien: Quien, clave: string, origen: Origen): Promise<Actualizaciones> {
    await this.exigirAdministrador(quien);
    await this.limites.gastar(TOPES.sistema, "pedir:" + quien.usuarioId);
    await this.exigirDisponible();
    await this.acceso.confirmarClave(quien, clave);
    if ((await this.apunte())?.state === "running" || (await this.pedidaEl())) throw choca("Ya hay una actualización en marcha", "Espera a que termine.");
    const pendiente = await this.pendiente();
    if (!pendiente?.count) throw choca("No hay nada que actualizar", "Ya tienes la última versión. Pulsa «Buscar actualizaciones» para volver a mirar.");
    if (!quien.organizacionId) throw sinPermiso("Entra en tu organización para actualizar ZOCO.");
    const instalada = await this.instalada();
    // Queda apuntado quién lo pidió antes de pedirlo: si no se puede apuntar, no se actualiza.
    await this.bd.con({ organizationId: quien.organizacionId, userId: quien.usuarioId }, (tx) =>
      anotar(tx, quien, "sistema.actualizar", "sistema", null, { de: instalada.version, a: pendiente.version ?? instalada.version, cambios: pendiente.count }));
    await this.acceso.suceso("sistema.actualizacion_pedida", "warning", origen, { usuarioId: quien.usuarioId, organizacionId: quien.organizacionId, cambios: pendiente.count });
    try { await writeFile(this.cfg.actualizaciones.solicitud!, "", { mode: 0o600 }); }
    catch { throw sinServicio("No se ha podido avisar al servidor. Actualiza desde el servidor con «actualizar.sh» y dile a quien te ayuda que el panel no puede dejar el aviso."); }
    return this.ver(quien);
  }

  private async exigirDisponible(): Promise<void> {
    const motivo = await this.porQueNo();
    if (motivo === "sin_instalador") throw choca("Aquí no se puede actualizar desde el panel", "Solo se puede en un servidor en el que ZOCO se instaló con su instalador.");
    if (motivo) throw choca("Aquí no se puede actualizar desde el panel", "La carpeta del programa no es una copia de su repositorio de GitHub.");
  }
}
