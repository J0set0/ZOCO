// Gráfico de áreas con curvas suaves, como el de la maqueta. Se dibuja en el servidor: no necesita JavaScript.
export interface Serie {
  nombre: string;
  color: string;
  valores: number[];
}

/**
 * El techo del gráfico: el primer número «redondo» que deja dentro la cifra más alta y cuyos cuartos son números enteros,
 * para que las cuatro marcas del eje salgan limpias (con 5 saldrían 3,75, 2,5 y 1,25).
 */
export function tope(maximo: number): number {
  if (!(maximo > 0)) return 4;
  const base = 10 ** Math.floor(Math.log10(Math.max(1, maximo)));
  return [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10, 12, 16, 20].map((f) => Math.round(f * base)).find((t) => t >= maximo && t % 4 === 0) ?? 4;
}

/** Une los puntos con curvas suaves. Las curvas no se salen de entre «arriba» y «abajo»: con días a cero y picos, no bajan del suelo. */
function suave(pts: [number, number][], arriba: number, abajo: number): string {
  const dentro = (y: number) => Math.min(abajo, Math.max(arriba, y));
  let d = `M${pts[0]![0].toFixed(1)},${pts[0]![1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!, p1 = pts[i]!, p2 = pts[i + 1]!, p3 = pts[i + 2] ?? p2;
    d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${dentro(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${dentro(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

export function Grafico({ id, series, maximo, ejeY, ejeX, etiqueta }: { id: string; series: Serie[]; maximo: number; ejeY: string[]; ejeX: string[]; etiqueta: string }) {
  const W = 600, H = 200;
  return (
    <div className="graf">
      <div className="ejey" aria-hidden="true">
        {ejeY.map((t) => <span key={t}>{t}</span>)}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={etiqueta}>
        <defs>
          {series.map((s, k) => (
            <linearGradient key={k} id={`${id}-${k}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={s.color} stopOpacity=".38" />
              <stop offset="1" stopColor={s.color} stopOpacity=".04" />
            </linearGradient>
          ))}
        </defs>
        {ejeY.map((_, g) => {
          const y = 6 + (g * (H - 12)) / (ejeY.length - 1);
          return <line key={g} x1="0" x2={W} y1={y} y2={y} stroke="#E9E7F5" strokeWidth="1" vectorEffect="non-scaling-stroke" />;
        })}
        {series.map((s, k) => {
          const n = s.valores.length;
          const d = suave(s.valores.map((v, i) => [(i / (n - 1)) * W, H - 6 - (v / maximo) * (H - 12)]), 6, H - 6);
          return (
            <g key={k}>
              <path d={`${d} L${W},${H - 6} L0,${H - 6} Z`} fill={`url(#${id}-${k})`} />
              <path d={d} fill="none" stroke={s.color} strokeWidth="2.4" vectorEffect="non-scaling-stroke" />
            </g>
          );
        })}
      </svg>
      <div className="ejex" aria-hidden="true">
        {ejeX.map((t) => <span key={t}>{t}</span>)}
      </div>
    </div>
  );
}
