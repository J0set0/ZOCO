/** Un número entero con el punto de los miles (1.000, 12.500), igual en el servidor que en el navegador. */
export const miles = (n: number) => String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
