import AsyncStorage from "@react-native-async-storage/async-storage";

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4600";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export type Role = "patient" | "caregiver" | "family";

export interface User {
  id: string;
  circleId: string;
  name: string;
  relation: string;
  email: string;
  role: Role;
}

export type PillShape = "round" | "oval" | "capsule" | "oblong" | "liquid" | "injection" | "inhaler" | "drops";
export interface PillLook {
  shape: PillShape;
  colors: string[];
}

export type DoseStatus = "upcoming" | "due" | "taken" | "taken_late" | "skipped" | "missed";

export interface DoseView {
  id: string;
  time: string;
  minute: number;
  date: string;
  status: DoseStatus;
  log: { status: "taken" | "skipped"; by: string; atMinute: number; atDate: string; reason: string | null; loggedAt: string } | null;
  medicine: { id: string; name: string; strength: string; form: string; instructions: string; purpose: string; unitsPerDose: number; critical: boolean; pill: PillLook; missedDoseNote: string };
}

export interface Alert {
  kind: "missed" | "refill" | "companion";
  severity: "urgent" | "warning" | "info";
  title: string;
  body: string;
  medicineId?: string;
  appointmentId?: string;
}

export interface Today {
  date: string;
  isToday: boolean;
  nowMinute: number;
  patientName: string;
  doses: DoseView[];
  next: DoseView | null;
  summary: { total: number; taken: number; skipped: number; missed: number; due: number; upcoming: number };
  alerts: Alert[];
}

export type Schedule =
  | { kind: "daily"; times: string[] }
  | { kind: "weekdays"; days: number[]; times: string[] }
  | { kind: "every"; everyDays: number; times: string[] };

export interface Medicine {
  id: string;
  name: string;
  strength: string;
  form: string;
  purpose: string;
  instructions: string;
  missedDoseNote: string;
  schedule: Schedule;
  unitsPerDose: number;
  startDate: string;
  endDate: string | null;
  stock: number;
  critical: boolean;
  pill: PillLook;
  unitsPerDay: number;
  daysOfStock: number | null;
  needsRefill: boolean;
  adherence: number | null;
  week: Array<{ date: string; doses: Array<{ time: string; status: DoseStatus }> }>;
}

export interface Appointment {
  id: string;
  title: string;
  withWhom: string;
  place: string;
  date: string;
  minute: number;
  daysAway: number;
  whenLabel: string;
  notes: string;
  companion: { id: string; name: string } | null;
}

export interface Circle {
  id: string;
  name: string;
  patientName: string;
  members: Array<{ id: string; name: string; relation: string; role: Role }>;
  me: User;
}

const TOKEN_KEY = "carecircle.token";
let token: string | null = null;

export async function loadToken() {
  token = await AsyncStorage.getItem(TOKEN_KEY).catch(() => null);
  return token;
}
export async function saveToken(t: string | null) {
  token = t;
  if (t) await AsyncStorage.setItem(TOKEN_KEY, t).catch(() => {});
  else await AsyncStorage.removeItem(TOKEN_KEY).catch(() => {});
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? "GET",
      headers: {
        ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "offline", "Can't reach CareCircle. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body?.error?.code ?? "error", body?.error?.message ?? "Something went wrong. Try again.");
  return body as T;
}

export const doseUrl = (id: string) => `/doses/${encodeURIComponent(id)}`;
