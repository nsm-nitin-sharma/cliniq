import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { checkRateLimit, getRequestContextMeta } from "@/lib/security";

export async function GET(request: NextRequest) {
  const meta = await getRequestContextMeta();
  const rl = checkRateLimit({
    key: `search:${meta.ipHash ?? "local"}`,
    limit: 60,
    windowMs: 60 * 1000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many search requests. Please wait a moment." },
      { status: 429 }
    );
  }

  const rawQuery = request.nextUrl.searchParams.get("q") ?? "";
  const q = rawQuery.trim().slice(0, 80);
  const now = new Date();

  if (!q) {
    const sponsored = await prisma.sponsoredPlacement.findMany({
      where: {
        isActive: true,
        startsAt: { lte: now },
        endsAt: { gte: now },
        clinic: { deletedAt: null, isPubliclyListed: true },
      },
      orderBy: [{ priorityWeight: "desc" }, { createdAt: "desc" }],
      take: 5,
      select: {
        id: true,
        headline: true,
        subtitle: true,
        badgeLabel: true,
        clinic: {
          select: { name: true, slug: true, city: true },
        },
        doctor: {
          select: { displayName: true, specialty: true, slug: true },
        },
      },
    });

    return NextResponse.json({
      results: sponsored.map((item) => ({
        id: item.id,
        name: item.doctor?.displayName ?? item.headline,
        specialty: item.doctor?.specialty ?? item.subtitle ?? "Featured Clinic",
        clinic: item.clinic.city
          ? `${item.clinic.name}, ${item.clinic.city}`
          : item.clinic.name,
        clinicSlug: item.clinic.slug,
        doctorSlug: item.doctor?.slug ?? null,
        badge: item.badgeLabel,
      })),
    });
  }

  const doctors = await prisma.doctorProfile.findMany({
    where: {
      deletedAt: null,
      isAcceptingBookings: true,
      clinicAssignments: {
        some: {
          isActive: true,
          clinic: { isPubliclyListed: true, deletedAt: null },
        },
      },
      OR: [
        { displayName: { contains: q, mode: "insensitive" } },
        { specialty: { contains: q, mode: "insensitive" } },
        {
          clinicAssignments: {
            some: {
              isActive: true,
              clinic: {
                OR: [
                  { name: { contains: q, mode: "insensitive" } },
                  { city: { contains: q, mode: "insensitive" } },
                ],
              },
            },
          },
        },
      ],
    },
    take: 12,
    orderBy: [{ googleRating: "desc" }, { displayName: "asc" }],
    select: {
      id: true,
      slug: true,
      displayName: true,
      qualifications: true,
      specialty: true,
      googleRating: true,
      clinicAssignments: {
        where: { isActive: true, clinic: { deletedAt: null } },
        orderBy: { isPrimaryClinic: "desc" },
        take: 1,
        select: {
          clinic: {
            select: { name: true, slug: true, city: true },
          },
        },
      },
    },
  });

  return NextResponse.json({
    results: doctors.map((doc) => {
      const clinic = doc.clinicAssignments[0]?.clinic;
      return {
        id: doc.id,
        name: doc.qualifications
          ? `${doc.displayName}, ${doc.qualifications}`
          : doc.displayName,
        specialty: doc.specialty,
        clinic: clinic
          ? clinic.city
            ? `${clinic.name}, ${clinic.city}`
            : clinic.name
          : "Cliniq Clinic",
        clinicSlug: clinic?.slug ?? null,
        doctorSlug: doc.slug,
        badge: doc.googleRating ? `${doc.googleRating.toFixed(1)}★` : null,
      };
    }),
  });
}
