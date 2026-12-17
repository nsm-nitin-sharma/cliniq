import { Suspense } from "react";
import { notFound } from "next/navigation";
import { WaitingRoomTvClient } from "@/components/tv/WaitingRoomTvClient";
import { getClinicTvBoardBySlug } from "@/lib/tv-pubsub";

async function WaitingRoomTvContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getClinicTvBoardBySlug(slug);
  if (!data.found) {
    notFound();
  }

  return (
    <WaitingRoomTvClient
      clinicSlug={slug}
      initialClinicName={data.clinicName}
      initialTvEnabled={data.tvEnabled}
      initialBoard={data.board}
    />
  );
}

export default function WaitingRoomTvPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0C0F16] text-white flex items-center justify-center text-[15px]">
          Connecting to clinic waiting room display…
        </div>
      }
    >
      <WaitingRoomTvContent params={params} />
    </Suspense>
  );
}
