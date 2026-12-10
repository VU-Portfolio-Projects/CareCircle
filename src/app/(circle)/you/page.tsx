import type { Metadata } from "next";
import { setTextSize, signOut } from "@/app/actions";
import { ReminderSettings } from "@/components/ReminderSettings";
import { Card, PageHeader, btn, cx } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/domain/roles";
import { largeText, requireCtx, service } from "@/lib/server/session";

export const metadata: Metadata = { title: "You" };

const ROLE_WHAT = { patient: "Marks their own doses", caregiver: "Manages medicines and visits", family: "Sees everything, marks doses, records refills" } as const;

export default async function YouPage() {
  const me = await requireCtx();
  const circle = await service().circle(me);
  const large = await largeText(me);
  return (
    <div className="mx-auto grid max-w-2xl gap-5">
      <PageHeader title={me.name}>
        {me.relation}. {ROLE_LABEL[me.role]}: {ROLE_WHAT[me.role].toLowerCase()}.
      </PageHeader>

      <form action={setTextSize}>
        <input type="hidden" name="large" value={large ? "0" : "1"} />
        <button
          role="switch"
          aria-checked={large}
          className={cx("flex w-full items-center gap-4 rounded-3xl border-2 bg-surface p-5 text-left shadow-card", large ? "border-brand" : "border-line")}
        >
          <span className="flex-1">
            <span className="block font-bold">Larger text</span>
            <span className="block text-[0.92rem] text-ink-soft">Makes everything in CareCircle bigger on this device, on top of the phone&apos;s own text size.</span>
          </span>
          <span aria-hidden className={cx("flex h-8 w-14 shrink-0 rounded-full p-1", large ? "justify-end bg-brand" : "justify-start bg-sunken")}>
            <span className="size-6 rounded-full bg-surface shadow" />
          </span>
        </button>
      </form>

      {me.role === "patient" && (
        <Card className="grid gap-2">
          <h2 className="text-[1.2rem] font-extrabold">Reminders</h2>
          <ReminderSettings />
        </Card>
      )}

      <Card className="grid gap-3">
        <h2 className="text-[1.2rem] font-extrabold">{circle.name}</h2>
        <ul className="grid gap-2">
          {circle.members.map((m) => (
            <li key={m.id} className="flex flex-wrap justify-between gap-x-4">
              <span className="font-bold">
                {m.name}
                {m.id === me.id ? " (you)" : ""}
              </span>
              <span className="text-ink-soft">
                {m.relation}, {ROLE_LABEL[m.role].toLowerCase()}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="grid gap-2">
        <h2 className="text-[1.2rem] font-extrabold">Put it on the home screen</h2>
        <p className="text-ink-soft">
          CareCircle works like an app once it&apos;s added to the home screen. On Android, open the browser menu and choose <strong className="text-ink">Install app</strong>. On an iPhone, tap <strong className="text-ink">Share</strong>, then{" "}
          <strong className="text-ink">Add to Home Screen</strong>.
        </p>
      </Card>

      <form action={signOut}>
        <button className={cx(btn("danger"), "w-full")}>Sign out</button>
      </form>
      <p className="text-[0.88rem] text-ink-faint">CareCircle is a portfolio project. It helps a family keep track; it doesn&apos;t replace a doctor or pharmacist, and it never says whether to take a missed dose.</p>
    </div>
  );
}
