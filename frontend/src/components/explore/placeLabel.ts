/** Card location line like Airbnb: "City, State", or "City, Country" when the state
 *  repeats the city (e.g. Goa, Goa -> Goa, India). */
export function placeLabel(l: { city: string; state: string; country?: string }) {
  return l.state && l.state !== l.city ? `${l.city}, ${l.state}` : `${l.city}, ${l.country || "India"}`;
}
