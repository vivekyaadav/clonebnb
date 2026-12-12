"use client";

import { useQuery } from "@tanstack/react-query";
import { addDays } from "date-fns";
import { useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";

import { api, ApiError, type ListingDetail } from "@/lib/api";
import { fromISODate, nightsBetween, today, toISODate } from "@/lib/dates";

export type Guests = { adults: number; children: number; infants: number; pets: number };
export const totalGuests = (g: Guests) => g.adults + g.children; // infants & pets don't count

/** Booked nights for the next year, as a Set of "YYYY-MM-DD". */
export function useAvailability(listingId: string) {
  const start = toISODate(today());
  const end = toISODate(addDays(today(), 365));
  return useQuery({
    queryKey: ["availability", listingId],
    queryFn: () => api.availability(listingId, start, end),
    select: (a) => ({ ...a, booked: new Set(a.unavailable) }),
    staleTime: 30_000,
  });
}

/**
 * Stay selection shared by the reserve card, the inline calendar and the mobile bar
 * (lifted to the listing page). Derives validity and fetches a live quote once the
 * dates and guests are complete.
 */
export function useStay(listing: ListingDetail, initial?: { checkIn?: string; checkOut?: string; guests?: number }) {
  const [range, setRange] = useState<DateRange | undefined>(() =>
    initial?.checkIn ? { from: fromISODate(initial.checkIn), to: initial.checkOut ? fromISODate(initial.checkOut) : undefined } : undefined,
  );
  const [guests, setGuests] = useState<Guests>({ adults: Math.max(1, initial?.guests ?? 1), children: 0, infants: 0, pets: 0 });
  const availability = useAvailability(listing.id);

  const nights = range?.from && range.to ? nightsBetween(range.from, range.to) : 0;
  const minNights = availability.data?.min_nights ?? listing.min_nights;
  const complete = nights > 0 && nights >= minNights && totalGuests(guests) <= listing.max_guests;

  const request = useMemo(
    () =>
      complete && range?.from && range.to
        ? { listing_id: listing.id, check_in: toISODate(range.from), check_out: toISODate(range.to), guests: totalGuests(guests) }
        : null,
    [complete, range, guests, listing.id],
  );

  const quote = useQuery({
    queryKey: ["quote", request],
    queryFn: () => api.quote(request!),
    enabled: request != null,
    retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 1,
  });

  return { range, setRange, guests, setGuests, nights, minNights, availability, request, quote };
}

export type Stay = ReturnType<typeof useStay>;

/** URL for the checkout page. */
export const checkoutHref = (r: NonNullable<Stay["request"]>) =>
  `/book/${r.listing_id}?check_in=${r.check_in}&check_out=${r.check_out}&guests=${r.guests}`;
