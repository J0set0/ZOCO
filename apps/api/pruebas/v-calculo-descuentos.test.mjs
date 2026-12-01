// El cálculo de los descuentos, sin base de datos: reparto al céntimo, porcentajes, mínimos, a qué se aplica y envío gratis.
import { test } from "node:test";
import assert from "node:assert/strict";
import { calcular, repartir } from "../dist/descuentos/calculo.js";

const L = (clave, importe, producto = "p" + clave, categorias = []) => ({ clave, importe, producto, categorias });
const suma = (m) => [...m.values()].reduce((n, c) => n + c, 0);

test("repartir no pierde ni regala un céntimo y nunca rebaja más de lo que vale una línea", () => {
  let r = repartir(1000, [L("a", 3333), L("b", 3333), L("c", 3334)]);
  assert.equal(suma(r), 1000);
  assert.deepEqual([...r.values()].sort(), [333, 333, 334].sort());
  r = repartir(10000, [L("a", 1500), L("b", 2500)]);
  assert.deepEqual([r.get("a"), r.get("b")], [1500, 2500], "si el importe pasa del total, se queda en el total");
  r = repartir(1, [L("a", 100), L("b", 900)]);
  assert.deepEqual([r.get("a"), r.get("b")], [0, 1]);
  for (let i = 0; i < 200; i++) {
    const lineas = Array.from({ length: 1 + (i % 5) }, (_, j) => L(String(j), 1 + ((i * 37 + j * 101) % 5000)));
    const importe = (i * 53) % 9000;
    const x = repartir(importe, lineas);
    assert.equal(suma(x), Math.min(importe, lineas.reduce((n, l) => n + l.importe, 0)));
    for (const l of lineas) assert.ok(x.get(l.clave) >= 0 && x.get(l.clave) <= l.importe);
  }
});

test("porcentaje, importe fijo y envío gratis", () => {
  const lineas = [L("a", 24500), L("b", 4500)];
  let r = calcular({ tipo: "percentage", porcentaje: 0.1 }, lineas);
  assert.deepEqual([r.aplica, r.porLinea.get("a"), r.porLinea.get("b"), r.ahorroEnProductos, r.envioGratis], [true, 2450, 450, 2900, false]);
  r = calcular({ tipo: "fixed_amount", importe: 1000 }, lineas);
  assert.deepEqual([r.porLinea.get("a"), r.porLinea.get("b"), r.ahorroEnProductos], [845, 155, 1000]);
  r = calcular({ tipo: "percentage", porcentaje: 1 }, lineas);
  assert.equal(r.ahorroEnProductos, 29000, "el 100 % deja el pedido a cero, no en negativo");
  r = calcular({ tipo: "free_shipping" }, lineas);
  assert.deepEqual([r.aplica, r.envioGratis, r.ahorroEnProductos], [true, true, 0]);
});

test("solo a unos productos o categorías, y con pedido mínimo", () => {
  const lineas = [L("bolso", 24500, "alba", ["bolsos"]), L("cinto", 6900, "ronda", ["cinturones"])];
  let r = calcular({ tipo: "percentage", porcentaje: 0.2, categorias: ["cinturones"] }, lineas);
  assert.deepEqual([r.porLinea.get("bolso"), r.porLinea.get("cinto")], [0, 1380]);
  r = calcular({ tipo: "fixed_amount", importe: 5000, productos: ["ronda"] }, lineas);
  assert.deepEqual([r.porLinea.get("bolso"), r.porLinea.get("cinto")], [0, 5000]);
  r = calcular({ tipo: "percentage", porcentaje: 0.2, categorias: ["cosas-que-no-hay"] }, lineas);
  assert.deepEqual([r.aplica, r.motivo], [false, "No hay en el pedido nada a lo que se aplique"]);
  r = calcular({ tipo: "percentage", porcentaje: 0.1, minimo: 50000 }, lineas);
  assert.deepEqual([r.aplica, r.motivo], [false, "Vale para pedidos desde 500,00 €: te faltan 186,00 €"]);
  r = calcular({ tipo: "free_shipping", minimo: 30000 }, lineas);
  assert.equal(r.aplica, true, "31.400 céntimos llegan al mínimo");
});

test("lleva 3 y paga 2: las más baratas salen gratis, por unidades y aunque sean productos distintos", () => {
  const regla = { tipo: "buy_x_get_y", pagadas: 2, gratis: 1 };
  const L2 = (clave, unidad, cantidad, producto = clave, categorias = []) => ({ clave, importe: unidad * cantidad, cantidad, producto, categorias });
  let r = calcular(regla, [L2("cami", 2000, 3)]);
  assert.deepEqual([r.aplica, r.porLinea.get("cami"), r.ahorroEnProductos], [true, 2000, 2000]);
  r = calcular(regla, [L2("cami", 2000, 2), L2("calce", 900, 1)]);
  assert.deepEqual([r.porLinea.get("cami"), r.porLinea.get("calce")], [0, 900], "la más barata es la que sale gratis");
  r = calcular(regla, [L2("cami", 2000, 4), L2("calce", 900, 3)]);
  assert.deepEqual([r.porLinea.get("cami"), r.porLinea.get("calce"), r.ahorroEnProductos], [0, 1800, 1800], "7 unidades: 2 grupos, 2 gratis");
  r = calcular(regla, [L2("cami", 2000, 2)]);
  assert.deepEqual([r.aplica, r.motivo], [false, "Lleva 3 y paga 2: añade 1 más de lo que entra"]);
  r = calcular({ ...regla, categorias: ["calcetines"] }, [L2("cami", 2000, 3), L2("calce", 900, 3, "calce", ["calcetines"])]);
  assert.deepEqual([r.porLinea.get("cami"), r.porLinea.get("calce")], [0, 900], "solo cuenta lo que entra");
  r = calcular({ tipo: "buy_x_get_y", pagadas: 1, gratis: 1 }, [{ clave: "x", importe: 1000, cantidad: 3, producto: "x", categorias: [] }]);
  assert.equal(r.porLinea.get("x"), 333, "2x1 con 10,00 € en tres unidades (3,34 + 3,33 + 3,33): sale gratis una de 3,33");
});
