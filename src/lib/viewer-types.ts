export type AuthRoleIntent = "patient" | "doctor";

export type LandingViewerState =
  | { kind: "guest" }
  | {
      kind: "patient";
      firstName: string;
      image: string | null;
      upcomingAppointmentsCount: number;
    }
  | {
      kind: "doctor_no_plan";
      firstName: string;
      image: string | null;
    }
  | {
      kind: "clinic_member";
      firstName: string;
      image: string | null;
      role: "CLINIC_ADMIN" | "DOCTOR" | "RECEPTION_STAFF";
      clinicName: string;
      workspacePath: "/dashboard" | "/staff";
      planTier: "TRIAL" | "PRO" | "ENTERPRISE";
    };

export const GUEST_VIEWER: LandingViewerState = { kind: "guest" };
