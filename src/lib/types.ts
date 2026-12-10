// Types the UI shares with the server. Type-only, so client components can import them.
export type { ActivityItem, AdherenceDay, Alert, AppointmentView, CircleView, DoseView, Me, MedicineView, TodayView } from "@/lib/server/service";
export type { DoseStatus, Schedule } from "@/lib/domain/schedule";
export type { Role } from "@/lib/domain/roles";
export type PillShape = "round" | "oval" | "capsule" | "oblong" | "liquid" | "injection" | "inhaler" | "drops";
export interface PillLook {
  shape: PillShape;
  colors: string[];
}
