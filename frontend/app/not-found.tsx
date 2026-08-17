import Link from "next/link";

// Next 14.2.35's built-in default not-found page throws
// "ReferenceError: location is not defined" when it gets server-rendered as
// part of a prefetch payload (it references `location` unguarded, which
// doesn't exist during SSR) — a framework bug, reproduced and confirmed by
// removing every other custom file and still hitting it. Defining our own
// avoids Next ever needing to render its broken default.
export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-6 text-center">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <Link href="/" className="text-sm text-primary underline underline-offset-4">
        Back to Signally
      </Link>
    </main>
  );
}
