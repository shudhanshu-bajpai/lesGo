import { Suspense } from "react";
import { WayloWorkspace } from "@/components/WayloWorkspace";

async function TripLoader({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  const { tripId } = await params;
  return <WayloWorkspace initialTripId={tripId} />;
}

export default function ShareableTripPage({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 p-8 dark:bg-slate-950">
          <div className="mx-auto max-w-6xl space-y-6 animate-pulse">
            <div className="h-56 rounded-3xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-80 rounded-3xl bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
      }
    >
      <TripLoader params={params} />
    </Suspense>
  );
}
