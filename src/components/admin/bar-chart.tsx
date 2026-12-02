/**
 * Graphique à barres en SVG (sans bibliothèque). Données réelles uniquement :
 * un mois sans activité affiche une barre nulle, jamais une valeur inventée.
 */
export function BarChart({
  data,
  format = (v) => String(v),
  label,
  color = "hsl(var(--primary))",
}: {
  data: { label: string; value: number }[];
  format?: (v: number) => string;
  label: string;
  color?: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const W = 600;
  const H = 180;
  const padB = 22;
  const padT = 18;
  const gap = 6;
  const bw = (W - gap * (data.length - 1)) / Math.max(1, data.length);
  const allZero = data.every((d) => d.value === 0);

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
        <line x1="0" x2={W} y1={H - padB} y2={H - padB} stroke="hsl(var(--border))" />
        {data.map((d, i) => {
          const h = ((H - padB - padT) * d.value) / max;
          const x = i * (bw + gap);
          const y = H - padB - h;
          return (
            <g key={d.label}>
              <title>{`${d.label} : ${format(d.value)}`}</title>
              <rect x={x} y={y} width={bw} height={Math.max(h, d.value > 0 ? 2 : 0)} rx="3" fill={color} />
              {d.value > 0 && data.length <= 12 && (
                <text x={x + bw / 2} y={y - 4} textAnchor="middle" fontSize="11" fontWeight="600" fill="hsl(var(--foreground))">
                  {format(d.value)}
                </text>
              )}
              <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="hsl(var(--muted-foreground))">
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
      {allZero && <figcaption className="mt-1 text-center text-xs text-muted-foreground">Aucune donnée sur la période.</figcaption>}
      {/* Équivalent texte pour les lecteurs d'écran */}
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
