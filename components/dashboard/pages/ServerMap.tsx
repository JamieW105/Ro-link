'use client';
import { mesh } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import atlas from 'world-atlas/land-110m.json';
const coast = mesh(atlas as unknown as Topology)
  .coordinates.map((line) =>
    line
      .map(([x, y], i) => (i ? 'L' : 'M') + (x + 180) + ',' + (90 - y))
      .join(''),
  )
  .join('');
export function ServerMap({ rows }: { rows: Record<string, unknown>[] }) {
  const pins = rows.flatMap((r) => {
    const latitude = Number(r.latitude),
      longitude = Number(r.longitude);
    if (
      r.latitude == null ||
      r.longitude == null ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    )
      return [];
    return [
      {
        x: longitude + 180,
        y: 90 - latitude,
        name: String(r.region || r.id),
        id: String(r.id),
      },
    ];
  });
  return (
    <figure>
      <svg
        viewBox="0 0 360 180"
        role="img"
        aria-label="Live game server locations"
        className="w-full rounded-lg bg-muted"
      >
        <path
          d={coast}
          fill="none"
          stroke="var(--dice-muted-foreground)"
          strokeWidth=".45"
        />
        {pins.map((p) => (
          <circle
            key={p.id}
            cx={p.x}
            cy={p.y}
            r="3"
            fill="var(--dice-primary)"
            stroke="var(--foreground)"
            strokeWidth=".5"
          >
            <title>{p.name}</title>
          </circle>
        ))}
      </svg>
      <figcaption className="mt-2 text-xs text-muted-foreground">
        {pins.length} of {rows.length} servers located · Natural Earth
      </figcaption>
    </figure>
  );
}
