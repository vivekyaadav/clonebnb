"use client";

import { addDays, isAfter, isBefore, isSameDay } from "date-fns";
import { DayPicker, type DateRange } from "react-day-picker";

import { firstBookableDay, toISODate } from "@/lib/dates";

/**
 * Two-month range calendar with half-open stay rules:
 *  - a booked night can never be a check-in or lie inside a stay,
 *  - but it CAN be the checkout day (the guest leaves that morning),
 *  - after picking check-in, checkout must be ≥ min_nights later and no later than
 *    the first booked night after check-in.
 * Selection is handled here (not by DayPicker's range logic) to apply those rules.
 */
export function StayCalendar({
  booked,
  minNights,
  range,
  onChange,
  months = 2,
}: {
  booked: Set<string>;
  minNights: number;
  range: DateRange | undefined;
  onChange: (r: DateRange | undefined) => void;
  months?: number;
}) {
  const first = firstBookableDay();
  const isBooked = (d: Date) => booked.has(toISODate(d));
  const choosingCheckout = !!range?.from && !range.to;

  // First booked night after check-in caps the latest possible checkout.
  let limit: Date | null = null;
  if (choosingCheckout && range?.from) {
    for (let d = addDays(range.from, 1), i = 0; i < 366; d = addDays(d, 1), i++) {
      if (isBooked(d)) {
        limit = d;
        break;
      }
    }
  }

  const disabled = (d: Date) => {
    if (isBefore(d, first)) return true;
    if (choosingCheckout && range?.from) {
      if (isAfter(d, range.from)) {
        if (limit && isAfter(d, limit)) return true;
        if (isBefore(d, addDays(range.from, minNights))) return true; // shorter than the minimum stay
        return false; // valid checkout (may be a booked night)
      }
      // clicking on/before check-in restarts the selection
    }
    return isBooked(d);
  };

  const select = (_r: DateRange | undefined, day: Date) => {
    if (!range?.from || range.to || !isAfter(day, range.from)) {
      onChange(isSameDay(day, range?.from ?? new Date(0)) && !range?.to ? undefined : { from: day, to: undefined });
    } else {
      onChange({ from: range.from, to: day });
    }
  };

  return (
    <DayPicker
      mode="range"
      numberOfMonths={months}
      pagedNavigation
      selected={range}
      onSelect={select}
      disabled={disabled}
      startMonth={first}
      endMonth={addDays(first, 365)}
      weekStartsOn={0}
      showOutsideDays={false}
      modifiers={{ booked: (d) => isBooked(d) && !isBefore(d, first) }}
      modifiersClassNames={{ booked: "rdp-booked" }}
      classNames={{
        root: "relative select-none",
        months: "flex flex-col gap-8 md:flex-row md:gap-12",
        month: "flex-1",
        month_caption: "mb-4 flex h-9 items-center justify-center text-base font-semibold",
        nav: "absolute inset-x-0 top-0 flex h-9 items-center justify-between",
        button_previous: "rounded-full p-2 hover:bg-zinc-100 disabled:opacity-25 disabled:hover:bg-transparent dark:hover:bg-zinc-800",
        button_next: "rounded-full p-2 hover:bg-zinc-100 disabled:opacity-25 disabled:hover:bg-transparent dark:hover:bg-zinc-800",
        chevron: "h-4 w-4 fill-zinc-800 dark:fill-zinc-200",
        month_grid: "w-full border-collapse",
        weekdays: "",
        weekday: "pb-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400",
        week: "",
        day: "p-0 text-center text-sm",
        day_button:
          "mx-auto flex h-11 w-11 items-center justify-center rounded-full font-semibold hover:border hover:border-zinc-900 dark:hover:border-zinc-100 disabled:cursor-default disabled:font-normal disabled:hover:border-0",
        today: "underline",
        disabled: "text-zinc-300 dark:text-zinc-600",
        selected: "rdp-selected",
        range_start: "rdp-range-start",
        range_end: "rdp-range-end",
        range_middle: "rdp-range-middle",
      }}
    />
  );
}
