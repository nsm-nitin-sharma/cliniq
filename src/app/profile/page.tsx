import { Suspense } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { decryptPhi } from "@/lib/crypto";
import { AuthorizationError, requireAuthenticatedUser } from "@/lib/rbac";
import { PortalChrome } from "@/components/portal/PortalChrome";
import { PatientProfileDashboard } from "@/components/patient/PatientProfileDashboard";

async function ProfileContent() {
  let principal;
  try {
    principal = await requireAuthenticatedUser();
  } catch (err) {
    if (err instanceof AuthorizationError) {
      redirect("/signin?callbackUrl=/profile");
    }
    throw err;
  }

  const [profile, appointments, linkedClinicsCount] = await Promise.all([
    prisma.patientProfile.upsert({
      where: { userId: principal.userId },
      update: {},
      create: {
        userId: principal.userId,
        fullName: principal.name ?? principal.email.split("@")[0] ?? "Patient",
        email: principal.email,
      },
      include: {
        dependents: {
          where: { deletedAt: null },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            fullName: true,
            sex: true,
            bloodGroup: true,
            dateOfBirth: true,
          },
        },
        clinicCharts: {
          where: { deletedAt: null },
          select: {
            id: true,
            prescriptions: {
              orderBy: { createdAt: "desc" },
              take: 15,
              select: {
                id: true,
                rxNumber: true,
                createdAt: true,
                clinic: { select: { name: true } },
                doctor: { select: { displayName: true } },
                dispatches: {
                  where: { channel: "EMAIL", status: "SENT" },
                  select: { id: true },
                  take: 1,
                },
              },
            },
          },
        },
      },
    }),
    prisma.appointment.findMany({
      where: { bookedByUserId: principal.userId },
      orderBy: { startsAt: "desc" },
      take: 25,
      select: {
        id: true,
        status: true,
        startsAt: true,
        clinic: { select: { name: true, city: true } },
        doctor: { select: { displayName: true, specialty: true } },
        service: { select: { name: true, durationMinutes: true } },
      },
    }),
    prisma.clinicPatient.count({
      where: {
        patientProfile: { userId: principal.userId },
        deletedAt: null,
      },
    }),
  ]);

  let decryptedPhone = "";
  if (profile.phoneEncrypted) {
    try {
      decryptedPhone = decryptPhi(profile.phoneEncrypted);
    } catch {
      decryptedPhone = "";
    }
  }

  const prescriptions = profile.clinicCharts
    .flatMap((chart) =>
      chart.prescriptions.map((rx) => ({
        id: rx.id,
        rxNumber: rx.rxNumber,
        clinicName: rx.clinic.name,
        doctorName: rx.doctor.displayName,
        createdAt: rx.createdAt.toISOString(),
        emailed: rx.dispatches.length > 0,
      }))
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      <PortalChrome
        clinicName="Patient Dashboard"
        roleLabel="Patient"
        userEmail={principal.email}
      />

      <PatientProfileDashboard
        initialProfile={{
          fullName: profile.fullName,
          email: profile.email ?? principal.email,
          phone: decryptedPhone,
          dateOfBirth: profile.dateOfBirth
            ? profile.dateOfBirth.toISOString().slice(0, 10)
            : "",
          sex: profile.sex ?? "",
          bloodGroup: profile.bloodGroup ?? "",
          dependents: profile.dependents.map((d) => ({
            id: d.id,
            fullName: d.fullName,
            sex: d.sex ?? "",
            bloodGroup: d.bloodGroup ?? "",
            dateOfBirth: d.dateOfBirth
              ? d.dateOfBirth.toISOString().slice(0, 10)
              : "",
          })),
        }}
        appointments={appointments.map((a) => ({
          id: a.id,
          status: a.status,
          startsAt: a.startsAt.toISOString(),
          clinicName: a.clinic.name,
          clinicCity: a.clinic.city,
          doctorName: a.doctor.displayName,
          specialty: a.doctor.specialty,
          serviceName: a.service?.name ?? null,
          durationMinutes: a.service?.durationMinutes ?? null,
        }))}
        prescriptions={prescriptions}
        linkedClinicsCount={linkedClinicsCount}
      />
    </div>
  );
}

export default function PatientProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-ivory px-4 py-12 max-w-[1200px] mx-auto">
          <div className="h-[520px] rounded-[24px] bg-surface border border-rule animate-pulse" />
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
