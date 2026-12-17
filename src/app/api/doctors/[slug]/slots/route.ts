import { NextRequest, NextResponse } from "next/server";
import {
  getDoctorPublicProfileBySlug,
  getDoctorSevenDayAvailability,
  toClinicDateIso,
} from "@/lib/booking-engine";
import { checkRateLimit, getRequestContextMeta } from "@/lib/security";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const t0 = performance.now();
  const meta = await getRequestContextMeta();
  const rl = checkRateLimit({
    key: `slots:${meta.ipHash ?? "local"}`,
    limit: 120,
    windowMs: 60 * 1000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many availability requests. Please slow down." },
      { status: 429 }
    );
  }

  const { slug } = await context.params;
  const profile = await getDoctorPublicProfileBySlug(slug);
  if (!profile) {
    return NextResponse.json({ error: "Doctor not found." }, { status: 404 });
  }

  const requestedServiceId = request.nextUrl.searchParams.get("serviceId");
  const service =
    (requestedServiceId
      ? profile.services.find((s) => s.id === requestedServiceId)
      : profile.services[0]) ?? profile.services[0];

  const rawStart = request.nextUrl.searchParams.get("startDate");
  const startDateIso =
    rawStart && /^\d{4}-\d{2}-\d{2}$/.test(rawStart)
      ? rawStart
      : toClinicDateIso(new Date(), profile.clinic.timezone);

  const days = await getDoctorSevenDayAvailability({
    doctorId: profile.doctor.id,
    clinicId: profile.clinic.id,
    timezone: profile.clinic.timezone,
    durationMinutes: service.durationMinutes,
    bufferMinutes:
      service.bufferAfterMinutes || profile.doctor.defaultSlotBufferMinutes,
    weeklySchedules: profile.weeklySchedules,
    startDateIso,
  });

  const elapsed = (performance.now() - t0).toFixed(2);
  return NextResponse.json(
    {
      doctorId: profile.doctor.id,
      serviceId: service.id,
      durationMinutes: service.durationMinutes,
      startDateIso,
      days,
    },
    {
      headers: {
        "Cache-Control": "no-store",
        "Server-Timing": `slots;dur=${elapsed}`,
      },
    }
  );
}
