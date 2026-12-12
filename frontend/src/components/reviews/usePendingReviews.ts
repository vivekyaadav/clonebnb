"use client";

import { useQuery } from "@tanstack/react-query";

import { useMe } from "@/lib/auth";
import { social } from "@/lib/social-api";

/** Completed stays the user can still review (from booking.completed events). */
export function usePendingReviews() {
  const me = useMe();
  return useQuery({ queryKey: ["pending-reviews"], queryFn: social.pendingReviews, enabled: !!me.data });
}
