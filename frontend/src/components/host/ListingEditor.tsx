"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { LoginPrompt } from "@/components/trips/LoginPrompt";
import { Counter } from "@/components/ui/Counter";
import { Icon } from "@/components/ui/Icon";
import { api, ApiError, type ListingDetail, type ListingIn } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { CITY_PRESETS, PROPERTY_TYPES } from "@/lib/places";

import { PhotoUploader } from "./PhotoUploader";

/** Form state: money as rupee strings (converted to paise on save), coordinates as strings. */
type Form = Omit<ListingIn, "price_per_night" | "cleaning_fee" | "lat" | "lng" | "status"> & {
  price: string;
  cleaning: string;
  lat: string;
  lng: string;
};

const EMPTY: Form = {
  title: "",
  description: "",
  property_type: "Apartment",
  room_type: "entire_place",
  max_guests: 2,
  bedrooms: 1,
  beds: 1,
  bathrooms: 1,
  price: "",
  cleaning: "0",
  min_nights: 1,
  address: "",
  city: "",
  state: "",
  country: "India",
  lat: "",
  lng: "",
  amenities: [],
  categories: [],
  photos: [],
};

const fromListing = (l: ListingDetail): Form => ({
  title: l.title,
  description: l.description,
  property_type: l.property_type,
  room_type: l.room_type as Form["room_type"],
  max_guests: l.max_guests,
  bedrooms: l.bedrooms,
  beds: l.beds,
  bathrooms: l.bathrooms,
  price: String(l.price_per_night / 100),
  cleaning: String(l.cleaning_fee / 100),
  min_nights: l.min_nights,
  address: l.address ?? "",
  city: l.city,
  state: l.state,
  country: l.country,
  lat: String(l.lat),
  lng: String(l.lng),
  amenities: l.amenities.map((a) => a.code),
  categories: l.categories.map((c) => c.slug),
  photos: l.photos.map(({ object_key, width, height }) => ({ object_key, width, height })),
});

/** Same limits as the API (docs/api.md) so most mistakes are caught before a round trip. */
function validate(f: Form, status: "draft" | "published"): Record<string, string> {
  const e: Record<string, string> = {};
  const len = f.title.trim().length;
  if (len < 5 || len > 120) e.title = "Title must be 5–120 characters";
  const d = f.description.trim().length;
  if (d < 20 || d > 5000) e.description = "Description must be 20–5000 characters";
  if (!f.property_type.trim()) e.property_type = "Pick a property type";
  const price = Number(f.price);
  if (!Number.isInteger(price) || price < 500) e.price = "Nightly price must be a whole number of at least ₹500";
  const cleaning = Number(f.cleaning);
  if (!Number.isInteger(cleaning) || cleaning < 0) e.cleaning = "Cleaning fee must be a whole number ≥ 0";
  if (!f.address.trim()) e.address = "Address is required";
  if (!f.city.trim()) e.city = "City is required";
  if (!f.state.trim()) e.state = "State is required";
  if (!f.country.trim()) e.country = "Country is required";
  const lat = Number(f.lat);
  const lng = Number(f.lng);
  if (f.lat === "" || Number.isNaN(lat) || lat < -90 || lat > 90) e.lat = "Latitude must be between -90 and 90";
  if (f.lng === "" || Number.isNaN(lng) || lng < -180 || lng > 180) e.lng = "Longitude must be between -180 and 180";
  if (f.beds < 1) e.beds = "At least one bed";
  if (status === "published" && f.photos.length === 0) e.photos = "Add at least one photo to publish";
  return e;
}

const toBody = (f: Form, status: "draft" | "published"): ListingIn => {
  const { price, cleaning, lat, lng, ...rest } = f;
  return {
    ...rest,
    title: f.title.trim(),
    description: f.description.trim(),
    price_per_night: Number(price) * 100,
    cleaning_fee: Number(cleaning) * 100,
    lat: Number(lat),
    lng: Number(lng),
    status,
  };
};

export function ListingEditor({ listingId }: { listingId?: string }) {
  const me = useMe();
  const existing = useQuery({
    queryKey: ["host-listing", listingId],
    queryFn: () => api.hostListing(listingId!),
    enabled: !!listingId && !!me.data?.is_host,
    staleTime: Infinity, // don't clobber the form with a background refetch
  });

  if (me.isPending) return null;
  if (!me.data?.is_host)
    return (
      <div className="mx-auto max-w-[820px] px-6 md:px-10">
        <LoginPrompt title="Log in as a host" text="Only hosts can create and edit listings." />
      </div>
    );
  if (listingId && existing.isPending) return <div className="mx-auto mt-10 h-96 max-w-[820px] animate-pulse rounded-2xl bg-zinc-100 dark:bg-zinc-800" />;
  if (listingId && existing.isError)
    return (
      <div className="py-32 text-center">
        <h1 className="text-2xl font-semibold">Listing not found</h1>
        <Link href="/host" className="mt-6 inline-block font-semibold underline">Back to dashboard</Link>
      </div>
    );
  // key: remount with fresh state after "Reload" fetches a newer version
  return <EditorForm key={existing.data?.version ?? "new"} listing={existing.data} />;
}

function EditorForm({ listing }: { listing?: ListingDetail }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [form, setForm] = useState<Form>(() => (listing ? fromListing(listing) : EMPTY));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<"draft" | "published" | null>(null);
  const amenities = useQuery({ queryKey: ["amenities"], queryFn: api.amenities, staleTime: Infinity });
  const categories = useQuery({ queryKey: ["categories"], queryFn: api.categories, staleTime: Infinity });

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const toggle = (k: "amenities" | "categories", v: string) =>
    setForm((f) => ({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] }));

  const save = useMutation({
    mutationFn: (status: "draft" | "published") =>
      listing ? api.updateListing(listing.id, { ...toBody(form, status), version: listing.version }) : api.createListing(toBody(form, status)),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ["host-listings"] });
      qc.invalidateQueries({ queryKey: ["listings"] });
      qc.setQueryData(["listing", saved.id], saved);
      qc.removeQueries({ queryKey: ["host-listing", saved.id] });
      router.push("/host");
    },
    onSettled: () => setSaving(null),
  });

  const submit = (status: "draft" | "published") => {
    const e = validate(form, status);
    setErrors(e);
    if (Object.keys(e).length) {
      document.getElementById(`f-${Object.keys(e)[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSaving(status);
    save.mutate(status);
  };

  const applyCity = (name: string) => {
    const p = CITY_PRESETS.find(([c]) => c === name);
    if (p) setForm((f) => ({ ...f, city: p[0], state: p[1], country: "India", lat: String(p[2]), lng: String(p[3]) }));
    else set("city", name);
  };

  const apiErr = save.error instanceof ApiError ? save.error : save.error ? new ApiError(0, (save.error as Error).message) : null;
  const grouped = Object.groupBy(amenities.data ?? [], (a) => a.category);

  return (
    <form onSubmit={(e) => e.preventDefault()} className="mx-auto w-full max-w-[820px] space-y-6 px-4 pb-36 pt-6 sm:px-6 md:px-10 md:pt-10">
      <div className="mb-2 flex items-center gap-3 md:mb-4 md:gap-4">
        <Link href="/host" aria-label="Back to dashboard" className="-ml-2 rounded-full p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800"><ChevronLeft size={20} /></Link>
        <h1 className="text-[26px] font-semibold leading-tight md:text-[32px]">{listing ? "Edit listing" : "Create a listing"}</h1>
      </div>

      <Section title="The basics">
        <Field id="title" label="Title" error={errors.title}>
          <input id="f-title" value={form.title} maxLength={120} onChange={(e) => set("title", e.target.value)} className={inputCls} placeholder="Sunny cottage with a sea-view deck" />
        </Field>
        <Field id="description" label="Description" error={errors.description} hint={`${form.description.trim().length}/5000`}>
          <textarea id="f-description" rows={6} value={form.description} maxLength={5000} onChange={(e) => set("description", e.target.value)} className={inputCls} />
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field id="property_type" label="Property type" error={errors.property_type}>
            <select id="f-property_type" value={form.property_type} onChange={(e) => set("property_type", e.target.value)} className={inputCls}>
              {[...new Set([...PROPERTY_TYPES, form.property_type])].map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>
          <Field id="room_type" label="Guests get">
            <select id="f-room_type" value={form.room_type} onChange={(e) => set("room_type", e.target.value as Form["room_type"])} className={inputCls}>
              <option value="entire_place">An entire place</option>
              <option value="private_room">A private room</option>
              <option value="shared_room">A shared room</option>
            </select>
          </Field>
        </div>
      </Section>

      <Section title="Location">
        <Field id="city" label="City" error={errors.city} hint="Pick a preset to fill state and map position">
          <input id="f-city" list="city-presets" value={form.city} onChange={(e) => applyCity(e.target.value)} className={inputCls} />
          <datalist id="city-presets">{CITY_PRESETS.map(([c, s]) => <option key={c} value={c}>{s}</option>)}</datalist>
        </Field>
        <Field id="address" label="Street address" error={errors.address}>
          <input id="f-address" value={form.address} onChange={(e) => set("address", e.target.value)} className={inputCls} />
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field id="state" label="State" error={errors.state}><input id="f-state" value={form.state} onChange={(e) => set("state", e.target.value)} className={inputCls} /></Field>
          <Field id="country" label="Country" error={errors.country}><input id="f-country" value={form.country} onChange={(e) => set("country", e.target.value)} className={inputCls} /></Field>
          <Field id="lat" label="Latitude" error={errors.lat}><input id="f-lat" inputMode="decimal" value={form.lat} onChange={(e) => set("lat", e.target.value)} className={inputCls} /></Field>
          <Field id="lng" label="Longitude" error={errors.lng}><input id="f-lng" inputMode="decimal" value={form.lng} onChange={(e) => set("lng", e.target.value)} className={inputCls} /></Field>
        </div>
      </Section>

      <Section title="Capacity">
        <div id="f-beds" className="divide-y divide-zinc-200 dark:divide-zinc-800">
          <Counter label="Guests" value={form.max_guests} min={1} max={16} onChange={(v) => set("max_guests", v)} />
          <Counter label="Bedrooms" value={form.bedrooms} min={0} max={20} onChange={(v) => set("bedrooms", v)} />
          <Counter label="Beds" value={form.beds} min={1} max={30} onChange={(v) => set("beds", v)} />
          <Counter label="Bathrooms" value={form.bathrooms} min={0.5} max={20} step={0.5} onChange={(v) => set("bathrooms", v)} />
          <Counter label="Minimum nights" value={form.min_nights} min={1} max={30} onChange={(v) => set("min_nights", v)} />
        </div>
      </Section>

      <Section title="Pricing">
        <div className="grid gap-6 sm:grid-cols-2">
          <Field id="price" label="Price per night (₹)" error={errors.price}>
            <input id="f-price" inputMode="numeric" value={form.price} onChange={(e) => set("price", e.target.value.replace(/\D/g, ""))} className={inputCls} placeholder="4500" />
          </Field>
          <Field id="cleaning" label="Cleaning fee (₹)" error={errors.cleaning}>
            <input id="f-cleaning" inputMode="numeric" value={form.cleaning} onChange={(e) => set("cleaning", e.target.value.replace(/\D/g, ""))} className={inputCls} />
          </Field>
        </div>
      </Section>

      <Section title="Amenities">
        {Object.entries(grouped).map(([cat, list]) => (
          <div key={cat} className="mb-6">
            <h3 className="mb-3 font-semibold">{cat}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {list?.map((a) => (
                <label key={a.code} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm ${form.amenities.includes(a.code) ? "border-zinc-900 bg-zinc-50 ring-1 ring-zinc-900 dark:border-zinc-100 dark:bg-zinc-800 dark:ring-zinc-100" : "border-zinc-200 hover:border-zinc-400 dark:border-zinc-700 dark:hover:border-zinc-500"}`}>
                  <input type="checkbox" className="sr-only" checked={form.amenities.includes(a.code)} onChange={() => toggle("amenities", a.code)} />
                  <Icon name={a.icon} size={20} /> {a.name}
                </label>
              ))}
            </div>
          </div>
        ))}
      </Section>

      <Section title="Categories" hint="Where your place shows up in the category bar">
        <div className="flex flex-wrap gap-2">
          {categories.data?.map((c) => {
            const on = form.categories.includes(c.slug);
            return (
              <button key={c.slug} type="button" aria-pressed={on} onClick={() => toggle("categories", c.slug)}
                className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm ${on ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900" : "border-zinc-300 hover:border-zinc-900 dark:border-zinc-600 dark:hover:border-zinc-200"}`}>
                <Icon name={c.icon} size={16} /> {c.name}
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Photos" hint="The first photo is the cover. Use ★ to make another photo the cover.">
        <div id="f-photos">
          <PhotoUploader photos={form.photos} onChange={(fn) => setForm((f) => ({ ...f, photos: fn(f.photos) }))} />
          {errors.photos && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{errors.photos}</p>}
        </div>
      </Section>

      {/* Sticky action bar (Airbnb's host flow footer); buttons split the width on phones. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
        <div className="mx-auto flex max-w-[820px] flex-wrap items-center justify-end gap-3 px-4 py-3 sm:px-6 md:px-10 md:py-4">
          {apiErr && (
            <p role="alert" className="w-full text-sm text-red-600 dark:text-red-400 sm:mr-auto sm:w-auto">
              {apiErr.status === 409 ? (
                <>This listing was changed elsewhere. <button type="button" className="font-semibold underline" onClick={() => location.reload()}>Reload</button></>
              ) : (
                apiErr.message
              )}
            </p>
          )}
          {Object.keys(errors).length > 0 && !apiErr && <p className="w-full text-sm text-red-600 dark:text-red-400 sm:mr-auto sm:w-auto">Please fix the highlighted fields.</p>}
          <button type="button" onClick={() => submit("draft")} disabled={!!saving}
            className="flex-1 rounded-lg border border-zinc-900 px-5 py-3 font-semibold hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-200 dark:hover:bg-zinc-800 sm:flex-none">
            {saving === "draft" ? "Saving…" : "Save as draft"}
          </button>
          <button type="button" onClick={() => submit("published")} disabled={!!saving}
            className="flex-1 rounded-lg bg-brand px-6 py-3 font-semibold text-white hover:brightness-95 disabled:opacity-50 sm:flex-none">
            {saving === "published" ? "Publishing…" : listing?.status === "published" ? "Save & publish" : "Publish"}
          </button>
        </div>
      </div>
    </form>
  );
}

const inputCls =
  "w-full rounded-lg border border-zinc-400 bg-white px-3 py-3 outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:focus:border-zinc-100 dark:focus:ring-zinc-100";

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6 md:p-8">
      <h2 className="text-[20px] font-semibold md:text-[22px]">{title}</h2>
      {hint && <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{hint}</p>}
      <div className="mt-6 space-y-6">{children}</div>
    </section>
  );
}

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={`f-${id}`} className="mb-2 flex justify-between text-sm font-semibold">
        {label}
        {hint && <span className="font-normal text-zinc-500 dark:text-zinc-400">{hint}</span>}
      </label>
      {children}
      {error && <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
