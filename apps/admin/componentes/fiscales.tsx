// ZOCO · Los datos fiscales con los que se factura: los mismos campos en la organización y en una tienda con datos propios.
import type { Problema } from "./pedir";
import { errorDe } from "./pedir";
import { Campo, Seleccion } from "./piezas";
import { conValor, nombreDePais, PAISES } from "./tiendas";

export interface Fiscales { legalName: string; taxId: string; line1: string; line2?: string | null; postalCode: string; city: string; region?: string | null; country: string }
/** Lo que falta para poder facturar con estos datos. */
export const faltanFiscales = (d: Partial<Fiscales> | null | undefined): boolean => !d || !d.legalName || !d.taxId || !d.line1 || !d.postalCode || !d.city || !d.country;
/** Los datos fiscales en una línea, para enseñarlos sin formulario. */
export const enUnaLinea = (d: Fiscales): string => [d.legalName, `NIF ${d.taxId}`, d.line1, d.line2, `${d.postalCode} ${d.city}`, d.region, nombreDePais(d.country)].filter(Boolean).join(" · ");

/** Los campos del formulario. «grupo» separa los nombres cuando hay dos formularios en la misma pantalla; «campo» es dónde los pone la API en sus errores. */
export function CamposFiscales({ antes, problema, grupo, campo }: { antes?: Partial<Fiscales> | null; problema: Problema | null; grupo: string; campo: string }) {
  const err = (k: keyof Fiscales) => errorDe(problema, `${campo}.${k}`);
  const id = (k: string) => `${grupo}-${k}`;
  return (
    <>
      <Campo id={id("legalName")} etiqueta="Razón social o nombre completo" defaultValue={antes?.legalName ?? ""} error={err("legalName")} maxLength={160} autoComplete="organization" placeholder="Por ejemplo: Mis Tiendas Online, S. L." />
      <div className="par">
        <Campo id={id("taxId")} etiqueta="NIF" defaultValue={antes?.taxId ?? ""} error={err("taxId")} maxLength={20} autoComplete="off" autoCapitalize="characters" placeholder="B12345674" />
        <Seleccion id={id("country")} etiqueta="País" defaultValue={antes?.country ?? "ES"} error={err("country")} opciones={conValor(PAISES, antes?.country ?? "ES")} />
      </div>
      <Campo id={id("line1")} etiqueta="Dirección" defaultValue={antes?.line1 ?? ""} error={err("line1")} maxLength={160} autoComplete="address-line1" placeholder="Calle, número, piso" />
      <div className="par">
        <Campo id={id("postalCode")} etiqueta="Código postal" defaultValue={antes?.postalCode ?? ""} error={err("postalCode")} maxLength={16} autoComplete="postal-code" inputMode="numeric" />
        <Campo id={id("city")} etiqueta="Localidad" defaultValue={antes?.city ?? ""} error={err("city")} maxLength={80} autoComplete="address-level2" />
      </div>
      <Campo id={id("region")} etiqueta="Provincia (opcional)" defaultValue={antes?.region ?? ""} error={err("region")} maxLength={80} autoComplete="address-level1" />
    </>
  );
}
/** Lee del formulario los datos fiscales de un grupo de campos. */
export function leerFiscales(f: FormData, grupo: string): Fiscales {
  const v = (k: string) => String(f.get(`${grupo}-${k}`) ?? "").trim();
  return { legalName: v("legalName"), taxId: v("taxId"), line1: v("line1"), line2: null, postalCode: v("postalCode"), city: v("city"), region: v("region") || null, country: v("country") };
}
