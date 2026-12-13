"use client";

import { useQuery } from "@tanstack/react-query";
import { Award, CalendarCheck, Clock, DoorOpen, KeyRound, ShieldCheck, Share, Star, Users } from "lucide-react";

import { InlineCalendar } from "@/components/booking/InlineCalendar";
import { MobileReserveBar } from "@/components/booking/MobileReserveBar";
import { ReserveCard } from "@/components/booking/ReserveCard";
import { useStay } from "@/components/booking/useStay";
import { Avatar } from "@/components/ui/Avatar";
import { SECONDARY_BUTTON } from "@/components/ui/buttons";
import { HeartButton } from "@/components/wishlists/HeartButton";
import { api, ApiError, type ListingDetail } from "@/lib/api";
import { formatRating, isGuestFavourite, plural, roomTypeLabel, yearsSince } from "@/lib/format";

import { Amenities } from "./Amenities";
import { Description } from "./Description";
import { ListingSkeleton } from "./ListingSkeleton";
import { LocationMap } from "./LocationMap";
import { PhotoGrid } from "./PhotoGrid";
import { Reviews } from "./Reviews";

function Highlights({ listing: l }: { listing: ListingDetail }) {
  const items = [
    l.host.is_superhost && {
      Icon: Award,
      title: `${l.host.name.split(" ")[0]} is a Superhost`,
      text: "Superhosts are experienced, highly rated hosts.",
    },
    l.amenities.some((a) => a.code === "self_checkin") && {
      Icon: DoorOpen,
      title: "Self check-in",
      text: "Check yourself in with the smart lock.",
    },
    { Icon: CalendarCheck, title: "Free cancellation before check-in", text: "Get a full refund if you change your mind." },
  ].filter(Boolean) as { Icon: typeof Award; title: string; text: string }[];
  return (
    <ul className="space-y-6 border-b border-zinc-200 py-8 dark:border-zinc-800">
      {items.map(({ Icon, title, text }) => (
        <li key={title} className="flex gap-6">
          <Icon size={24} strokeWidth={1.5} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">{title}</p>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">{text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** "Guest favourite" summary box: badge text, rating with stars, review count. */
function GuestFavourite({ listing: l }: { listing: ListingDetail }) {
  return (
    <a
      href="#reviews"
      className="mt-6 grid grid-cols-[1fr_auto_auto] items-center rounded-xl border border-zinc-200 px-4 py-4 text-left md:px-6 dark:border-zinc-800"
    >
      <span className="pr-4">
        <span className="flex items-center gap-1.5 text-[15px] font-semibold leading-5 md:text-base">
          <Award size={18} strokeWidth={1.8} className="shrink-0" /> Guest favourite
        </span>
        <span className="mt-0.5 hidden text-sm text-zinc-500 sm:block dark:text-zinc-400">One of the most loved homes on clonebnb, according to guests</span>
      </span>
      <span className="flex flex-col items-center border-l border-zinc-200 px-4 dark:border-zinc-800">
        <span className="text-lg font-semibold leading-6">{formatRating(l.rating_avg)}</span>
        <span className="flex gap-px" aria-label={`${formatRating(l.rating_avg)} out of 5`}>
          {Array.from({ length: 5 }, (_, i) => <Star key={i} size={9} className="fill-current" />)}
        </span>
      </span>
      <span className="flex flex-col items-center border-l border-zinc-200 pl-4 dark:border-zinc-800">
        <span className="text-lg font-semibold leading-6">{l.review_count}</span>
        <span className="text-xs underline">Reviews</span>
      </span>
    </a>
  );
}

function MeetHost({ listing: l }: { listing: ListingDetail }) {
  const years = yearsSince(l.host.host_since);
  return (
    <section className="border-t border-zinc-200 py-12 dark:border-zinc-800">
      <h2 className="mb-6 text-[22px] font-semibold">Meet your host</h2>
      <div className="grid gap-10 md:grid-cols-[minmax(0,380px)_1fr]">
        <div className="flex items-center gap-6 rounded-3xl p-6 shadow-[0_6px_20px_rgba(0,0,0,0.2)] md:gap-8 md:p-8 dark:border dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-none">
          <div className="flex flex-col items-center">
            <Avatar id={l.host.id} name={l.host.name} size={104} />
            <p className="mt-3 text-[26px] font-bold">{l.host.name.split(" ")[0]}</p>
            {l.host.is_superhost && (
              <p className="flex items-center gap-1 text-sm font-semibold"><Award size={14} /> Superhost</p>
            )}
          </div>
          <dl className="flex-1 divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
            <div className="pb-3"><dt className="text-[22px] font-bold">{l.host_review_count}</dt><dd>Reviews</dd></div>
            <div className="py-3"><dt className="text-[22px] font-bold">{l.host_listing_count}</dt><dd>Listings</dd></div>
            {years && <div className="pt-3"><dt className="text-[22px] font-bold">{years}</dt><dd>Years hosting</dd></div>}
          </dl>
        </div>
        <div>
          {l.host.bio && <p className="leading-6">{l.host.bio}</p>}
          <p className="mt-6 font-semibold">Host details</p>
          <p className="text-zinc-600 dark:text-zinc-400">Response rate: 100% · Responds within an hour</p>
          <button className={`mt-6 ${SECONDARY_BUTTON}`} disabled title="Messaging is coming soon">
            Message host
          </button>
        </div>
      </div>
    </section>
  );
}

/** "Things to know": house rules, safety, cancellation (static policy for the demo). */
function ThingsToKnow({ listing: l }: { listing: ListingDetail }) {
  const has = (code: string) => l.amenities.some((a) => a.code === code);
  const cols = [
    {
      title: "House rules",
      Icon: KeyRound,
      lines: ["Check-in after 2:00 pm", "Checkout before 11:00 am", `${plural(l.max_guests, "guest")} maximum`],
    },
    {
      title: "Safety & property",
      Icon: ShieldCheck,
      lines: [
        has("smoke_alarm") ? "Smoke alarm" : "Smoke alarm not reported",
        has("fire_extinguisher") ? "Fire extinguisher" : "Fire extinguisher not reported",
        has("first_aid") ? "First aid kit" : "First aid kit not reported",
      ],
    },
    {
      title: "Cancellation policy",
      Icon: CalendarCheck,
      lines: ["Free cancellation before check-in.", "Review the full policy for this stay before you book."],
    },
  ];
  return (
    <section className="border-t border-zinc-200 py-12 dark:border-zinc-800">
      <h2 className="mb-6 text-[22px] font-semibold">Things to know</h2>
      <div className="grid gap-8 md:grid-cols-3">
        {cols.map(({ title, Icon, lines }) => (
          <div key={title}>
            <Icon size={22} strokeWidth={1.5} className="mb-3" />
            <h3 className="mb-3 font-semibold">{title}</h3>
            <ul className="space-y-2 text-zinc-700 dark:text-zinc-300">
              {lines.map((line, i) => (
                <li key={line} className="flex items-center gap-2">
                  {i === 0 && title === "House rules" ? <Clock size={14} className="shrink-0" /> : i === 2 && title === "House rules" ? <Users size={14} className="shrink-0" /> : null}
                  {line}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

export function ListingView({ id }: { id: string }) {
  const { data: l, error, isPending } = useQuery({ queryKey: ["listing", id], queryFn: () => api.listing(id) });

  if (isPending) return <ListingSkeleton />;
  if (error) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="py-32 text-center">
        <h1 className="text-2xl font-semibold">{notFound ? "This listing isn't available" : "Something went wrong"}</h1>
        <p className="mt-2 text-zinc-500 dark:text-zinc-400">{notFound ? "It may have been removed by the host." : "Please try again."}</p>
      </div>
    );
  }

  return <LoadedListing listing={l} />;
}

function LoadedListing({ listing: l }: { listing: ListingDetail }) {
  const stay = useStay(l);
  const years = yearsSince(l.host.host_since);
  const share = async () => {
    const url = window.location.href;
    if (navigator.share) await navigator.share({ title: l.title, url }).catch(() => {});
    else await navigator.clipboard?.writeText(url).catch(() => {});
  };
  return (
    <article className="mx-auto max-w-[1120px] px-6 pb-28 md:px-10 md:pt-6 lg:pb-12 xl:px-0">
      {/* Title row above the photos from md up; on mobile the title sits below the carousel. */}
      <div className="mb-6 hidden items-end justify-between gap-4 md:flex">
        <h1 className="text-[26px] font-semibold leading-8">{l.title}</h1>
        <div className="flex shrink-0 gap-2 text-sm font-semibold">
          <button onClick={share} className="flex items-center gap-2 rounded-lg px-3 py-2 underline hover:bg-zinc-100 dark:hover:bg-zinc-800"><Share size={16} /> Share</button>
          <HeartButton listingId={l.id} photoKey={l.photos[0]?.object_key} variant="text" />
        </div>
      </div>

      <PhotoGrid photos={l.photos} title={l.title} listingId={l.id} />

      {/* Mobile: content is a sheet with a rounded top edge sliding over the carousel. */}
      <div className="relative -mx-6 -mt-6 rounded-t-3xl bg-background px-6 pt-6 md:mx-0 md:mt-0 md:rounded-none md:px-0 md:pt-0">
        <h1 className="text-center text-[26px] font-semibold leading-8 md:hidden">{l.title}</h1>
        <div className="mt-6 grid grid-cols-1 gap-12 md:mt-8 lg:grid-cols-[minmax(0,1fr)_372px] lg:gap-24">
          <div>
            {/* Phones: centred summary, as in Airbnb's app-style listing page. */}
            <section className="border-b border-zinc-200 pb-8 text-center md:text-left dark:border-zinc-800">
              <h2 className="text-base md:text-[22px] md:font-semibold">
                {roomTypeLabel(l.room_type, l.property_type)} in {l.city}, {l.country}
              </h2>
              <p className="mt-1 text-sm text-zinc-600 md:text-base md:text-inherit dark:text-zinc-400 md:dark:text-inherit">
                {plural(l.max_guests, "guest")} · {plural(l.bedrooms, "bedroom")} · {plural(l.beds, "bed")} ·{" "}
                {plural(l.bathrooms, "bath")}
              </p>
              {isGuestFavourite(l) ? (
                <GuestFavourite listing={l} />
              ) : (
                <p className="mt-2 flex items-center justify-center gap-1 font-semibold md:mt-1 md:justify-start">
                  <Star size={14} className="fill-current" /> {formatRating(l.rating_avg)}
                  {l.review_count > 0 && <> · <a href="#reviews" className="underline">{plural(l.review_count, "review")}</a></>}
                </p>
              )}
            </section>

            <div className="flex items-center gap-6 border-b border-zinc-200 py-6 dark:border-zinc-800">
              <Avatar id={l.host.id} name={l.host.name} size={40} />
              <div>
                <p className="font-semibold">Hosted by {l.host.name}</p>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {[l.host.is_superhost && "Superhost", years && `${plural(years, "year")} hosting`].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>

            <Highlights listing={l} />
            <Description text={l.description} />
            <div className="border-t border-zinc-200 dark:border-zinc-800">
              <Amenities amenities={l.amenities} />
            </div>
            <InlineCalendar stay={stay} city={l.city} />
          </div>
          <aside className="hidden lg:block">
            <ReserveCard listing={l} stay={stay} />
          </aside>
        </div>

        <Reviews listing={l} />
        <LocationMap lat={l.lat} lng={l.lng} label={`${l.city}, ${l.state}, ${l.country}`} />
        <MeetHost listing={l} />
        <ThingsToKnow listing={l} />
      </div>
      <MobileReserveBar listing={l} stay={stay} />
    </article>
  );
}
