"use client";

// Next.js remounts `template.tsx` (unlike layout.tsx) on every navigation,
// which is what makes a per-route enter animation possible without a routing
// library. One authored moment — fade + slight rise — not scattered effects.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-in">{children}</div>;
}
