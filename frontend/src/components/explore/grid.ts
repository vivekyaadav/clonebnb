/**
 * Airbnb's explore breakpoints: 1 column below 550px, then 2 / 3 / 4 / 5 / 6 at
 * 550 / 950 / 1128 / 1640 / 1880px. With the map open the list gets ~60% of the
 * width, so it stays at 2 columns until very wide screens.
 */
export const GRID =
  "grid grid-cols-1 gap-x-6 gap-y-10 min-[550px]:grid-cols-2 min-[950px]:grid-cols-3 min-[1128px]:grid-cols-4 min-[1640px]:grid-cols-5 min-[1880px]:grid-cols-6";
export const GRID_WITH_MAP = "grid grid-cols-1 gap-x-6 gap-y-10 min-[550px]:grid-cols-2 min-[1640px]:grid-cols-3";

/** Page gutters: 24px mobile, 40px tablet, 48px desktop (and a max width on huge screens). */
export const GUTTER = "mx-auto w-full max-w-[2520px] px-6 min-[744px]:px-10 min-[1128px]:px-12";
