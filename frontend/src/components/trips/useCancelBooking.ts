"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";

/** Cancel a booking and refresh everything that shows it or its nights. */
export function useCancelBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.cancelBooking,
    onSuccess: (b) => {
      qc.invalidateQueries({ queryKey: ["trips"] });
      qc.invalidateQueries({ queryKey: ["host-bookings"] });
      qc.invalidateQueries({ queryKey: ["availability", b.listing_id] });
      qc.setQueryData(["booking", b.id], b);
    },
  });
}
