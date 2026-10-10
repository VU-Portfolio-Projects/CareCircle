/**
 * Who can do what in a care circle.
 *
 * - patient: the person being cared for. Sees their day and marks their own doses.
 * - caregiver: manages medicines and appointments, marks doses, invites people.
 * - family: sees everything and can mark doses ("I watched Amma take it"),
 *   but can't change prescriptions.
 *
 * Changing medicines is limited to caregivers because a wrong edit to a
 * schedule is the most dangerous thing anyone can do in this app.
 */
export type Role = "patient" | "caregiver" | "family";

export type Action = "view" | "mark_dose" | "edit_medicines" | "refill" | "edit_appointments" | "take_appointment" | "invite";

const MATRIX: Record<Role, Action[]> = {
  patient: ["view", "mark_dose", "take_appointment"],
  caregiver: ["view", "mark_dose", "edit_medicines", "refill", "edit_appointments", "take_appointment", "invite"],
  family: ["view", "mark_dose", "refill", "take_appointment"],
};

export const can = (role: Role, action: Action) => MATRIX[role].includes(action);

export const ROLE_LABEL: Record<Role, string> = { patient: "Cared for", caregiver: "Caregiver", family: "Family" };
