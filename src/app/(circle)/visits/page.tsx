import type { Metadata } from "next";
import { AddVisit } from "@/components/AddVisit";
import { CompanionButton } from "@/components/CompanionButton";
import { Card, PageHeader, cx } from "@/components/ui";
import { firstName } from "@/lib/format";
import { requireCtx, service } from "@/lib/server/session";

export const metadata: Metadata = { title: "Visits" };

export default async function VisitsPage() {
  const me = await requireCtx();
  const svc = service();
  const visits = (await svc.appointments(me)).filter((a) => a.daysAway >= 0);
  const patient = me.role === "patient";
  const first = firstName(me.patientName);
  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <PageHeader title={patient ? "Your doctor visits" : "Doctor visits"}>{patient ? "Who's taking you, and what to bring." : "Say who's going, so nobody has to ask in the family group."}</PageHeader>
      {visits.length === 0 && <Card>No visits coming up.</Card>}
      <ul className="grid gap-4">
        {visits.map((a) => {
          const mine = a.companion?.id === me.id;
          const soon = a.daysAway <= 3;
          return (
            <Card as="li" key={a.id} tone={!a.companion && soon && !patient ? "info" : undefined} className="grid gap-2">
              <p className={cx("text-[0.9rem] font-bold uppercase tracking-wide", soon ? "text-brand" : "text-ink-faint")}>{a.whenLabel}</p>
              <h2 className="text-[1.3rem] font-extrabold">{a.title}</h2>
              <p className="text-ink-soft">
                {a.withWhom}
                {a.place ? `, ${a.place}` : ""}
              </p>
              {a.notes ? <p className="text-[0.95rem]">{a.notes}</p> : null}
              <p className={cx("mt-1 flex items-center gap-2 font-bold", a.companion ? "text-taken" : "text-late")}>
                <span aria-hidden>{a.companion ? "✓" : "!"}</span>
                {a.companion
                  ? mine
                    ? "You're going"
                    : `${firstName(a.companion.name)} is going`
                  : patient
                    ? "The family is arranging who goes with you"
                    : "Nobody is going yet"}
              </p>
              {!patient &&
                (a.companion ? (
                  (mine || me.role === "caregiver") && (
                    <CompanionButton appointmentId={a.id} going={false} kind="quiet" label={mine ? "I can't go any more" : `Take ${firstName(a.companion.name)} off this`} />
                  )
                ) : (
                  <CompanionButton appointmentId={a.id} label={`I'll go with ${first}`} />
                ))}
            </Card>
          );
        })}
      </ul>
      {me.role === "caregiver" && <AddVisit today={svc.localNow(me).date} />}
    </div>
  );
}
