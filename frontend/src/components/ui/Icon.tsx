"use client";

import { DynamicIcon, type IconName } from "lucide-react/dynamic";

/** Renders a lucide icon by its kebab-case name (as stored for categories/amenities). */
export function Icon({ name, size = 24, className }: { name: string; size?: number; className?: string }) {
  return (
    <DynamicIcon
      name={name as IconName}
      size={size}
      strokeWidth={1.5}
      className={className}
      fallback={() => <span style={{ width: size, height: size }} className="inline-block" />}
    />
  );
}
