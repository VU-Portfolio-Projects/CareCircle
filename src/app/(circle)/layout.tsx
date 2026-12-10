import { DemoBar } from "@/components/DemoBar";
import { Nav } from "@/components/Nav";
import { Reminders } from "@/components/Reminders";
import { requireCtx, service } from "@/lib/server/session";

export default async function CircleLayout({ children }: LayoutProps<"/">) {
  const me = await requireCtx();
  const circle = await service().circle(me);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <a href="#main" className="sr-only z-50 rounded-lg bg-brand px-4 py-2 font-bold text-brand-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>
      <Nav patient={me.role === "patient"} />
      <div className="min-w-0">
        {circle.isDemo && <DemoBar role={me.role} name={me.name} clockShifted={circle.clockShifted} />}
        <main id="main" className="mx-auto min-w-0 max-w-5xl px-4 pt-5 pb-32 sm:px-6 lg:px-10 lg:pt-8 lg:pb-16">
          {children}
        </main>
      </div>
      {me.role === "patient" && <Reminders />}
    </div>
  );
}
