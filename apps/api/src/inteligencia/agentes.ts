// ZOCO · El registro de agentes. Un agente es una forma de trabajar de la IA: quién es, de qué se ocupa, qué instrucciones lleva y
// qué herramientas puede usar. Los agentes están aquí, en el programa: una organización solo puede apagarlos, bajarles el nivel
// y añadirles instrucciones propias (tabla ai_agents). Ningún agente toca la base de datos: todo pasa por sus herramientas.
//
// Niveles: 0 lee y analiza · 1 recomienda · 2 prepara cambios para que una persona los apruebe. No hay más niveles todavía:
// que un agente ejecute algo por su cuenta es de la fase 6 y hará falta el motor de límites.
export type Nivel = 0 | 1 | 2;
export const NIVELES: Record<Nivel, string> = { 0: "Solo lee y analiza", 1: "Lee y recomienda", 2: "Prepara cambios para que alguien los apruebe" };

export interface Agente {
  clave: string;
  nombre: string;
  /** Qué hace, en una frase, para el panel. */
  que: string;
  /** De qué se ocupa, punto por punto, para el panel. */
  responsabilidades: string[];
  /** Lo que se le dice a la IA cuando trabaja como este agente (además de las reglas comunes). */
  instrucciones: string;
  herramientas: string[];
  nivel: Nivel;
}

export const AGENTES: Agente[] = [
  {
    clave: "director", nombre: "Director",
    que: "Atiende lo que le pides desde cualquier pantalla: mira los datos de tus tiendas, te los explica y deja preparados los cambios que convengan.",
    responsabilidades: [
      "Entender qué le pides y en qué pantalla y tienda estás",
      "Mirar las ventas, las visitas, los productos, los pedidos y las existencias antes de contestar",
      "Explicar las cifras y los avisos de Análisis con palabras llanas",
      "Preparar mejoras de los textos de un producto para que tú las apruebes",
    ],
    instrucciones: [
      "Eres el agente director: recibes lo que pide la persona, miras lo necesario con tus herramientas y contestas tú.",
      "Si te piden explicar cifras o avisos, mira las cifras del periodo y compáralas con el periodo anterior antes de opinar; di qué ha pasado, a qué puede deberse y qué haría falta mirar para estar seguro.",
      "Si te piden mejorar los textos de un producto, lee antes el producto. Escribe para vender en una tienda online española: claro, concreto, sin exagerar y sin inventar características, materiales, medidas ni garantías que no estén ya en el producto.",
    ].join("\n"),
    herramientas: ["ver_resumen", "ver_cifras", "buscar_productos", "ver_producto", "ver_pedidos", "ver_existencias_bajas", "proponer_textos_de_producto"],
    nivel: 2,
  },
];
export const agente = (clave: string): Agente | undefined => AGENTES.find((a) => a.clave === clave);
