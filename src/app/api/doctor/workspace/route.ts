import { NextRequest, NextResponse } from "next/server";
import { loadDoctorWorkspaceBootstrap } from "@/lib/doctor-bootstrap";
import { AuthorizationError, requireClinicAccess } from "@/lib/rbac";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireClinicAccess({ permission: "clinic:read" });
    if (actor.role === "RECEPTION_STAFF") {
      return NextResponse.json(
        { error: "Doctor or Clinic Admin role required." },
        { status: 403 }
      );
    }

    const rawDate =
      request.nextUrl.searchParams.get("date") ??
      new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      return NextResponse.json({ error: "Invalid date." }, { status: 400 });
    }

    const workspace = await loadDoctorWorkspaceBootstrap(actor, rawDate);
    return NextResponse.json({ ok: true, workspace });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Unable to load doctor workspace." },
      { status: 500 }
    );
  }
}
