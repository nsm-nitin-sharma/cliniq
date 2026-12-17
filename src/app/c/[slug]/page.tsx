import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { getPrimaryDoctorSlugByClinicSlug } from "@/lib/booking-engine";

async function ClinicBookingResolver({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const doctorSlug = await getPrimaryDoctorSlugByClinicSlug(slug);
  if (!doctorSlug) {
    return notFound();
  }
  return redirect(`/d/${encodeURIComponent(doctorSlug)}`);
}

export default function ClinicPublicRedirectPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen cliniq-mesh-ivory" />}>
      <ClinicBookingResolver params={params} />
    </Suspense>
  );
}
