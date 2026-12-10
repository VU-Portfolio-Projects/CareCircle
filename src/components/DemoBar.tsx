import { switchPerson } from "@/app/actions";
import type { Role } from "@/lib/types";

const PEOPLE: Array<{ role: Role; name: string }> = [
  { role: "patient", name: "Lakshmi" },
  { role: "caregiver", name: "Priya" },
  { role: "family", name: "Arjun" },
];
const ROLE_WORD: Record<Role, string> = { patient: "cared for", caregiver: "caregiver", family: "family" };

/** In a visitor's demo circle: who you're viewing as, and one tap to see it as someone else. */
export function DemoBar({ role, name, clockShifted }: { role: Role; name: string; clockShifted: boolean }) {
  return (
    <div className="border-b border-line bg-brand-soft">
      <form action={switchPerson} className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 text-[0.88rem]">
        <p className="mr-auto">
          <span className="font-bold">Demo circle.</span> You&apos;re {name.split(" ")[0]} ({ROLE_WORD[role]}).
          {clockShifted ? <span className="text-ink-soft"> It&apos;s night in Kochi, so this demo&apos;s clock starts at lunchtime.</span> : null}
        </p>
        <span className="text-ink-soft" id="switch-label">
          See it as
        </span>
        <span className="flex gap-2" role="group" aria-labelledby="switch-label">
          {PEOPLE.filter((p) => p.role !== role).map((p) => (
            <button key={p.role} name="role" value={p.role} className="min-h-10 rounded-full border-2 border-brand bg-surface px-3.5 font-bold text-brand hover:bg-brand hover:text-brand-ink">
              {p.name}
            </button>
          ))}
        </span>
      </form>
    </div>
  );
}
