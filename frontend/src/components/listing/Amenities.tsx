"use client";

import { useState } from "react";

import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import type { Amenity } from "@/lib/api";

export function Amenities({ amenities }: { amenities: Amenity[] }) {
  const [open, setOpen] = useState(false);
  const byCategory = Object.groupBy(amenities, (a) => a.category);

  return (
    <section className="py-12">
      <h2 className="mb-6 text-[22px] font-semibold">What this place offers</h2>
      <ul className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
        {amenities.slice(0, 10).map((a) => (
          <li key={a.code} className="flex items-center gap-4">
            <Icon name={a.icon} size={24} /> {a.name}
          </li>
        ))}
      </ul>
      {amenities.length > 10 && (
        <button onClick={() => setOpen(true)} className="mt-8 rounded-lg border border-zinc-900 px-6 py-3 font-semibold hover:bg-zinc-50 dark:border-zinc-100 dark:hover:bg-zinc-800">
          Show all {amenities.length} amenities
        </button>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="What this place offers">
        <div className="p-6">
          {Object.entries(byCategory).map(([category, list]) => (
            <div key={category} className="mb-8">
              <h3 className="mb-2 text-lg font-semibold">{category}</h3>
              <ul>
                {list?.map((a) => (
                  <li key={a.code} className="flex items-center gap-4 border-b border-zinc-200 py-5 dark:border-zinc-800">
                    <Icon name={a.icon} size={24} /> {a.name}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Modal>
    </section>
  );
}
