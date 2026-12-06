import { u } from "../lib/textos";
// Una dirección que no lleva a ninguna tienda.
export default function NoEncontrada() {
  return (
    <main className="vacio-total">
      <h1 className="serif">{u("Esta tienda no existe")}</h1>
      <p>{u("Puede que la dirección esté mal escrita o que la tienda ya no esté abierta.")}</p>
    </main>
  );
}
