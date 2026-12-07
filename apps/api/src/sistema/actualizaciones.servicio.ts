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

/** La versión instalada, como la apunta el servidor al instalar y al actualizar. También se lee con desconfianza. */
const Version = z.object({
  version: z.string().min(1).max(40),
  commit: z.string().regex(/^[0-9a-f]{40}$/),
  date: z.iso.datetime({ offset: true }),
  // Solo un repositorio por https o una carpeta del servidor, y un nombre de rama corriente: van a una orden de git.
  origin: z.string().max(500).regex(/^(https:\/\/|\/)[^\s]+$/),
  branch: z.string().max(100).regex(/^[A-Za-z0-9._][A-Za-z0-9._\/-]*$/),
});

interface Fuente {
  /** Con qué empieza cada orden de git: en qué repositorio mira. */
  base: string[];
  /** La versión instalada y la última que se conoce del repositorio, como las nombra git. */
  desde: string; destino: string;
  /** El archivo que git toca cada vez que baja novedades: dice cuándo se miró por última vez. */
  senal: string;
  instalada: { version: string; commit: string | null; date: string | null };
  traer: () => Promise<void>;
}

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

  /** Lanza git. Nunca con nada que venga de la web: las órdenes son fijas, y dónde mirar lo dice el servidor. */
  private async git(orden: string[], milisegundos = 10_000): Promise<string> {
    const { stdout } = await lanzar("git", orden, {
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

  /**
   * De dónde se sabe qué hay instalado y qué hay nuevo. Hay dos maneras, y la elige el servidor:
   *   · Si el servidor apunta la versión instalada («version.json», que el programa lee y no puede escribir), el programa no toca
   *     su propia carpeta —que no es suya—: baja las novedades a una copia aparte del repositorio, en su carpeta de datos, y compara.
   *   · Si no la apunta (un servidor que todavía no ha pasado a ese reparto), mira en la carpeta del programa, como al principio.
   */
  private async fuente(): Promise<Fuente | null> {
    const { solicitud, estado, raiz } = this.cfg.actualizaciones;
    if (!solicitud || !estado) return null;
    let apuntada: z.infer<typeof Version> | null = null;
    try { apuntada = Version.parse(JSON.parse(await readFile(join(dirname(estado), "version.json"), "utf8"))); } catch { /* no la apunta */ }
    if (apuntada) {
      const espejo = join(dirname(dirname(solicitud)), "novedades.git");
      const { origin, branch } = apuntada;
      return {
        base: ["--git-dir", espejo], desde: apuntada.commit, destino: "refs/heads/nuevo", senal: join(espejo, "FETCH_HEAD"),
        instalada: { version: apuntada.version, commit: apuntada.commit.slice(0, 7), date: apuntada.date },
        traer: async () => {
          try { await stat(join(espejo, "HEAD")); } catch { await this.git(["init", "--quiet", "--bare", espejo]); }
          await this.git(["--git-dir", espejo, "fetch", "--quiet", "--no-tags", "--", origin, `+refs/heads/${branch}:refs/heads/nuevo`], 90_000);
        },
      };
    }
    const base = ["-C", raiz];
    try {
      if ((await this.git([...base, "rev-parse", "--is-inside-work-tree"])) !== "true") return null;
      await this.git([...base, "remote", "get-url", "origin"]);
      const rama = await this.git([...base, "rev-parse", "--abbrev-ref", "HEAD"]);
      let version = this.cfg.version;
      try { version = (JSON.parse(await readFile(join(raiz, "package.json"), "utf8")) as { version: string }).version; } catch { /* vale la de la API */ }
      const [commit, date] = (await this.git([...base, "log", "-1", "--format=%h%x1f%cI"])).split("\x1f");
      return {
        base, desde: "HEAD", destino: "origin/" + rama, senal: join(await this.git([...base, "rev-parse", "--absolute-git-dir"]), "FETCH_HEAD"),
        instalada: { version, commit: commit ?? null, date: date ?? null },
        traer: async () => { await this.git([...base, "fetch", "--quiet", "origin", rama], 45_000); },
      };
    } catch { return null; }
  }

  private async porQueNo(): Promise<Actualizaciones["reason"]> {
    const { solicitud, estado } = this.cfg.actualizaciones;
    if (!solicitud || !estado) return "sin_instalador";
    return (await this.fuente()) ? null : "sin_repositorio";
  }

  /** La versión que hay puesta cuando aquí no se puede actualizar desde el panel: la del propio programa. */
  private async instaladaSinFuente(): Promise<Actualizaciones["installed"]> {
    let version = this.cfg.version;
    try { version = (JSON.parse(await readFile(join(this.cfg.actualizaciones.raiz, "package.json"), "utf8")) as { version: string }).version; } catch { /* vale la de la API */ }
    try {
      const [commit, date] = (await this.git(["-C", this.cfg.actualizaciones.raiz, "log", "-1", "--format=%h%x1f%cI"])).split("\x1f");
      return { version, commit: commit ?? null, date: date ?? null };
    } catch { return { version, commit: null, date: null }; }
  }

  /** Lo que hay en GitHub y no está instalado, sin salir a internet: con lo que se bajó la última vez que se miró. */
  private async pendiente(f: Fuente): Promise<Actualizaciones["pending"]> {
    try {
      const tramo = `${f.desde}..${f.destino}`;
      const count = Number(await this.git([...f.base, "rev-list", "--count", tramo]));
      if (!count) return { count: 0, version: null, changes: [] };
      const lineas = (await this.git([...f.base, "log", `--format=%h%x1f%s%x1f%cI`, "-n", String(CAMBIOS_A_LA_VISTA), tramo])).split("\n").filter(Boolean);
      let version: string | null = null;
      try { version = (JSON.parse(await this.git([...f.base, "show", `${f.destino}:package.json`])) as { version?: string }).version ?? null; } catch { /* sin número */ }
      return { count, version, changes: lineas.map((l) => { const [id, title, date] = l.split("\x1f"); return { id: id ?? "", title: (title ?? "").slice(0, 300), date: date ?? "" }; }) };
    } catch { return null; }
  }

  private async miradoEl(f: Fuente): Promise<string | null> {
    try { return (await stat(f.senal)).mtime.toISOString(); } catch { return null; }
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
    const f = await this.fuente();
    if (!f) return { available: false, reason: await this.porQueNo(), installed: await this.instaladaSinFuente(), pending: null, checkedAt: null, run: null, requestedAt: null };
    const [pending, checkedAt, run, requestedAt] = await Promise.all([this.pendiente(f), this.miradoEl(f), this.apunte(), this.pedidaEl()]);
    return { available: true, reason: null, installed: f.instalada, pending, checkedAt, run, requestedAt };
  }

  /** Mira en GitHub si hay versión nueva. Solo baja la información: no cambia el programa instalado. */
  async buscar(quien: Quien): Promise<Actualizaciones> {
    await this.exigirAdministrador(quien);
    await this.limites.gastar(TOPES.sistema, "buscar:" + quien.usuarioId);
    const f = await this.exigirDisponible();
    if ((await this.apunte())?.state === "running") throw choca("Hay una actualización en marcha", "Espera a que termine.");
    try { await f.traer(); }
    catch { throw sinServicio("No se ha podido mirar en GitHub si hay versión nueva. Comprueba que el servidor tiene internet y vuelve a intentarlo."); }
    return this.ver(quien);
  }

  /** Pide al servidor que actualice. Vuelve a pedir la contraseña: es lo más delicado que se puede hacer desde el panel. */
  async pedir(quien: Quien, clave: string, origen: Origen): Promise<Actualizaciones> {
    await this.exigirAdministrador(quien);
    await this.limites.gastar(TOPES.sistema, "pedir:" + quien.usuarioId);
    const f = await this.exigirDisponible();
    await this.acceso.confirmarClave(quien, clave);
    if ((await this.apunte())?.state === "running" || (await this.pedidaEl())) throw choca("Ya hay una actualización en marcha", "Espera a que termine.");
    const pendiente = await this.pendiente(f);
    if (!pendiente?.count) throw choca("No hay nada que actualizar", "Ya tienes la última versión. Pulsa «Buscar actualizaciones» para volver a mirar.");
    if (!quien.organizacionId) throw sinPermiso("Entra en tu organización para actualizar ZOCO.");
    const instalada = f.instalada;
    // Queda apuntado quién lo pidió antes de pedirlo: si no se puede apuntar, no se actualiza.
    await this.bd.con({ organizationId: quien.organizacionId, userId: quien.usuarioId }, (tx) =>
      anotar(tx, quien, "sistema.actualizar", "sistema", null, { de: instalada.version, a: pendiente.version ?? instalada.version, cambios: pendiente.count }));
    await this.acceso.suceso("sistema.actualizacion_pedida", "warning", origen, { usuarioId: quien.usuarioId, organizacionId: quien.organizacionId, cambios: pendiente.count });
    try { await writeFile(this.cfg.actualizaciones.solicitud!, "", { mode: 0o600 }); }
    catch { throw sinServicio("No se ha podido avisar al servidor. Actualiza desde el servidor con «actualizar.sh» y dile a quien te ayuda que el panel no puede dejar el aviso."); }
    return this.ver(quien);
  }

  private async exigirDisponible(): Promise<Fuente> {
    const f = await this.fuente();
    if (f) return f;
    if ((await this.porQueNo()) === "sin_instalador") throw choca("Aquí no se puede actualizar desde el panel", "Solo se puede en un servidor en el que ZOCO se instaló con su instalador.");
    throw choca("Aquí no se puede actualizar desde el panel", "La carpeta del programa no es una copia de su repositorio de GitHub.");
  }
}
