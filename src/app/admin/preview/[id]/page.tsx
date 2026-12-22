import { Suspense } from "react";
import { AdminClientPreview } from "./admin-client-preview";

function PreviewFallback() {
  return (
    <main className="relative min-h-[calc(100vh-4.5rem)] flex-1 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_85%_-10%,rgba(245,154,26,0.18),transparent_55%),radial-gradient(ellipse_55%_45%_at_5%_30%,rgba(56,130,246,0.14),transparent_60%),linear-gradient(165deg,#050d18_0%,#0a1a31_42%,#0d2344_100%)]"
      />
      <div className="relative mx-auto w-full max-w-6xl px-4 py-8 pb-24">
        <div className="space-y-4">
          <div className="h-40 animate-pulse rounded-2xl bg-white/8" />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="h-36 animate-pulse rounded-2xl bg-white/8" />
            <div className="h-36 animate-pulse rounded-2xl bg-white/8" />
          </div>
          <div className="h-64 animate-pulse rounded-2xl bg-white/8" />
        </div>
      </div>
    </main>
  );
}

export default function AdminClientPreviewPage() {
  return (
    <Suspense fallback={<PreviewFallback />}>
      <AdminClientPreview />
    </Suspense>
  );
}
