// ZOCO · Dónde se guardan las fotos y los archivos. Dos formas con las mismas cuatro operaciones:
//   - una carpeta del servidor, fuera de lo que se sirve al público (para un servidor pequeño y para las pruebas);
//   - un almacén compatible con S3 (MinIO en el ordenador, o el que se contrate en producción).
// La clave de cada archivo la pone siempre ZOCO («org/<organización>/store/<tienda>/<archivo>»): nunca sale de lo que escribe alguien.
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { CreateBucketCommand, DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { AlmacenLocal, AlmacenS3 } from "../configuracion.js";

export interface Almacen {
  /** Guarda lo que llega por el flujo. Si el flujo falla a medias, no queda nada guardado. */
  guardar(clave: string, flujo: Readable, tipo: string, bytes: number): Promise<void>;
  /** Abre un archivo para leerlo. */
  leer(clave: string): Promise<Readable>;
  /** Borra un archivo. Si ya no estaba, no pasa nada. */
  borrar(clave: string): Promise<void>;
}

export const ALMACEN = Symbol("ALMACEN");
const CLAVE_VALIDA = /^org\/[0-9a-f-]{36}\/store\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/;
function exigirClave(clave: string): void {
  if (!CLAVE_VALIDA.test(clave)) throw new Error("Clave de archivo no válida: " + clave);
}

export class AlmacenEnCarpeta implements Almacen {
  private readonly raiz: string;
  constructor(cfg: AlmacenLocal) { this.raiz = resolve(cfg.carpeta); }
  private ruta(clave: string): string {
    exigirClave(clave);
    const ruta = resolve(join(this.raiz, ...clave.split("/")));
    if (!ruta.startsWith(this.raiz + sep)) throw new Error("La clave se sale de la carpeta de archivos");
    return ruta;
  }
  async guardar(clave: string, flujo: Readable): Promise<void> {
    const ruta = this.ruta(clave);
    await mkdir(dirname(ruta), { recursive: true });
    // Se escribe en un archivo aparte y se cambia de nombre al terminar: nadie lee nunca un archivo a medias.
    const temporal = `${ruta}.subiendo-${process.pid}-${Date.now()}`;
    try {
      await pipeline(flujo, createWriteStream(temporal, { mode: 0o600 }));
      await rename(temporal, ruta);
    } catch (error) {
      await rm(temporal, { force: true });
      throw error;
    }
  }
  async leer(clave: string): Promise<Readable> {
    const ruta = this.ruta(clave);
    await stat(ruta);
    return createReadStream(ruta);
  }
  async borrar(clave: string): Promise<void> { await rm(this.ruta(clave), { force: true }); }
}

export class AlmacenS3Compatible implements Almacen {
  private readonly s3: S3Client;
  private cuboListo: Promise<void> | null = null;
  constructor(private readonly cfg: AlmacenS3) {
    // Sin las sumas de control nuevas de AWS: muchos almacenes compatibles (MinIO antiguos, otros proveedores) no las entienden.
    this.s3 = new S3Client({ endpoint: cfg.direccion, region: cfg.region, forcePathStyle: true, credentials: { accessKeyId: cfg.clave, secretAccessKey: cfg.secreto },
      requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED" });
  }
  /** La primera vez comprueba que existe el cubo, y si no, lo crea (así MinIO funciona recién instalado). */
  private cubo(): Promise<void> {
    this.cuboListo ??= (async () => {
      try { await this.s3.send(new HeadBucketCommand({ Bucket: this.cfg.cubo })); }
      catch { await this.s3.send(new CreateBucketCommand({ Bucket: this.cfg.cubo })); }
    })().catch((error: unknown) => { this.cuboListo = null; throw error; });
    return this.cuboListo;
  }
  async guardar(clave: string, flujo: Readable, tipo: string, bytes: number): Promise<void> {
    exigirClave(clave);
    await this.cubo();
    // Se sube de una vez con su tamaño exacto. Para archivos muy grandes, la subida por partes llegará con la subida directa.
    await this.s3.send(new PutObjectCommand({ Bucket: this.cfg.cubo, Key: clave, Body: flujo, ContentType: tipo, ContentLength: bytes }));
  }
  async leer(clave: string): Promise<Readable> {
    exigirClave(clave);
    const r = await this.s3.send(new GetObjectCommand({ Bucket: this.cfg.cubo, Key: clave }));
    if (!r.Body) throw new Error("El almacén no ha devuelto el archivo");
    return r.Body instanceof Readable ? r.Body : Readable.fromWeb(r.Body as never);
  }
  async borrar(clave: string): Promise<void> {
    exigirClave(clave);
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.cfg.cubo, Key: clave }));
  }
}

export function crearAlmacen(cfg: AlmacenLocal | AlmacenS3): Almacen {
  return cfg.tipo === "s3" ? new AlmacenS3Compatible(cfg) : new AlmacenEnCarpeta(cfg);
}
