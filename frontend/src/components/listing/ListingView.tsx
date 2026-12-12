"use client";

import { useQuery } from "@tanstack/react-query";
import { Award, CalendarCheck, DoorOpen, Share, Star } from "lucide-react";

import { InlineCalendar } from "@/components/booking/InlineCalendar";
import { MobileReserveBar } from "@/components/booking/MobileReserveBar";
import { ReserveCard } from "@/components/booking/ReserveCard";
import { useStay } from "@/components/booking/useStay";
import { Avatar } from "@/components/ui/Avatar";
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
    <ul className="space-y-6 border-b border-zinc-200 py-8">
      {items.map(({ Icon, title, text }) => (
        <li key={title} className="flex gap-6">
          <Icon size={24} strokeWidth={1.5} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">{title}</p>
            <p className="text-sm text-zinc-500">{text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function MeetHost({ listing: l }: { listing: ListingDetail }) {
  const years = yearsSince(l.host.host_since);
  return (
    <section className="border-t border-zinc-200 py-12">
      <h2 className="mb-6 text-[22px] font-semibold">Meet your host</h2>
      <div className="grid gap-10 md:grid-cols-[minmax(0,380px)_1fr]">
        <div className="flex items-center gap-8 rounded-3xl p-8 shadow-[0_6px_20px_rgba(0,0,0,0.2)]">
          <div className="flex flex-col items-center">
            <Avatar id={l.host.id} name={l.host.name} size={104} />
            <p className="mt-3 text-[26px] font-bold">{l.host.name.split(" ")[0]}</p>
            {l.host.is_superhost && (
              <p className="flex items-center gap-1 text-sm font-semibold"><Award size={14} /> Superhost</p>
            )}
          </div>
          <dl className="flex-1 divide-y divide-zinc-200 text-sm">
            <div className="pb-3"><dt className="text-[22px] font-bold">{l.host_review_count}</dt><dd>Reviews</dd></div>
            <div className="py-3"><dt className="text-[22px] font-bold">{l.host_listing_count}</dt><dd>Listings</dd></div>
            {years && <div className="pt-3"><dt className="text-[22px] font-bold">{years}</dt><dd>Years hosting</dd></div>}
          </dl>
        </div>
        <div>
          {l.host.bio && <p className="leading-6">{l.host.bio}</p>}
          <p className="mt-6 font-semibold">Host details</p>
          <p className="text-zinc-600">Response rate: 100% · Responds within an hour</p>
          <button className="mt-6 rounded-lg bg-zinc-900 px-6 py-3 font-semibold text-white" disabled title="Messaging is coming soon">
            Message host
          </button>
        </div>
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
        <p className="mt-2 text-zinc-500">{notFound ? "It may have been removed by the host." : "Please try again."}</p>
      </div>
    );
  }

  return <LoadedListing listing={l} />;
}

function LoadedListing({ listing: l }: { listing: ListingDetail }) {
  const stay = useStay(l);
  const years = yearsSince(l.host.host_since);
  return (
    <article className="mx-auto max-w-[1120px] px-6 pb-28 pt-6 md:px-10 lg:pb-12 xl:px-0">
      <div className="mb-6 flex items-end justify-between gap-4">
        <h1 className="text-[26px] font-semibold leading-8">{l.title}</h1>
        <div className="hidden shrink-0 gap-2 text-sm font-semibold md:flex">
          <button className="flex items-center gap-2 rounded-lg px-3 py-2 underline hover:bg-zinc-100"><Share size={16} /> Share</button>
          <HeartButton listingId={l.id} photoKey={l.photos[0]?.object_key} variant="text" />
        </div>
      </div>

      <PhotoGrid photos={l.photos} title={l.title} />

      <div className="mt-8 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_372px] lg:gap-24">
        <div>
          <section className="border-b border-zinc-200 pb-8">
            <h2 className="text-[22px] font-semibold">
              {roomTypeLabel(l.room_type, l.property_type)} in {l.city}, {l.country}
            </h2>
            <p className="mt-1">
              {plural(l.max_guests, "guest")} · {plural(l.bedrooms, "bedroom")} · {plural(l.beds, "bed")} ·{" "}
              {plural(l.bathrooms, "bath")}
            </p>
            {isGuestFavourite(l) ? (
              <div className="mt-6 flex items-center justify-between rounded-xl border border-zinc-200 px-6 py-4">
                <p className="font-semibold">Guest favourite <span className="block text-sm font-normal text-zinc-500">One of the most loved homes on clonebnb</span></p>
                <p className="text-center"><span className="block text-lg font-semibold">{formatRating(l.rating_avg)}</span><span className="text-xs">★★★★★</span></p>
                <a href="#reviews" className="text-center"><span className="block text-lg font-semibold">{l.review_count}</span><span className="text-xs underline">Reviews</span></a>
              </div>
            ) : (
              <p className="mt-1 flex items-center gap-1 font-semibold">
                <Star size={14} className="fill-current" /> {formatRating(l.rating_avg)}
                {l.review_count > 0 && <> · <a href="#reviews" className="underline">{plural(l.review_count, "review")}</a></>}
              </p>
            )}
          </section>

          <div className="flex items-center gap-6 border-b border-zinc-200 py-6">
            <Avatar id={l.host.id} name={l.host.name} size={40} />
            <div>
              <p className="font-semibold">Hosted by {l.host.name}</p>
              <p className="text-sm text-zinc-500">
                {[l.host.is_superhost && "Superhost", years && `${plural(years, "year")} hosting`].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>

          <Highlights listing={l} />
          <Description text={l.description} />
          <div className="border-t border-zinc-200">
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
      <MobileReserveBar listing={l} stay={stay} />
    </article>
  );
}
