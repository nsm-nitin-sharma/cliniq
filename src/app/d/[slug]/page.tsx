import { Suspense } from "react";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import {
  getDoctorPublicProfileBySlug,
  getDoctorSevenDayAvailability,
  toClinicDateIso,
} from "@/lib/booking-engine";
import { DoctorBookingClient } from "@/components/booking/DoctorBookingClient";

async function DoctorProfileContent({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    service?: string;
    date?: string;
    slot?: string;
  }>;
}) {
  const [{ slug }, resolvedQuery, session] = await Promise.all([
    params,
    searchParams,
    auth().catch(() => null),
  ]);

  const profile = await getDoctorPublicProfileBySlug(slug);
  if (!profile) {
    notFound();
  }

  const chosenService =
    (resolvedQuery.service
      ? profile.services.find((s) => s.id === resolvedQuery.service)
      : profile.services[0]) ?? profile.services[0];

  const todayIso = toClinicDateIso(new Date(), profile.clinic.timezone);
  const initialDays = await getDoctorSevenDayAvailability({
    doctorId: profile.doctor.id,
    clinicId: profile.clinic.id,
    timezone: profile.clinic.timezone,
    durationMinutes: chosenService.durationMinutes,
    bufferMinutes:
      chosenService.bufferAfterMinutes ||
      profile.doctor.defaultSlotBufferMinutes,
    weeklySchedules: profile.weeklySchedules,
    startDateIso: todayIso,
  });

  return (
    <DoctorBookingClient
      profile={profile}
      initialDays={initialDays}
      initialServiceId={chosenService.id}
      initialDateIso={resolvedQuery.date ?? null}
      initialSlotIso={resolvedQuery.slot ?? null}
      viewer={
        session?.user?.id
          ? {
              isAuthenticated: true,
              name: session.user.name ?? session.user.email ?? "Patient",
              email: session.user.email ?? "",
            }
          : {
              isAuthenticated: false,
              name: null,
              email: null,
            }
      }
    />
  );
}

export default function DoctorPublicBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    service?: string;
    date?: string;
    slot?: string;
  }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen cliniq-mesh-ivory p-6 sm:p-10">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 h-96 rounded-3xl bg-recessed motion-safe:animate-pulse" />
            <div className="lg:col-span-7 h-96 rounded-3xl bg-surface border border-rule motion-safe:animate-pulse" />
          </div>
        </div>
      }
    >
      <DoctorProfileContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
