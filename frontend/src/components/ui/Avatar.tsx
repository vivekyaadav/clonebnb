const COLORS = ["#4f46e5", "#0d9488", "#c2410c", "#7c3aed", "#0369a1", "#be123c", "#15803d", "#a16207"];

/** Initials avatar; colour derived from the user id so it is stable. Seed users have no photos. */
export function Avatar({ id, name, size = 40 }: { id: string; name: string; size?: number }) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const color = COLORS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, background: color, fontSize: size * 0.38 }}
    >
      {initials}
    </span>
  );
}
