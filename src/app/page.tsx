import { redirect } from "next/navigation";
import { DemoPicker, EmailSignIn } from "@/components/DemoPicker";
import { Wordmark } from "@/components/Logo";
import { Pill } from "@/components/Pill";
import { Notice } from "@/components/ui";
import { currentCtx } from "@/lib/server/session";

export default async function Welcome({ searchParams }: PageProps<"/">) {
  if (await currentCtx()) redirect("/today");
  const signedOut = (await searchParams).signedout === "1";
  return (
    <main className="mx-auto grid min-h-dvh max-w-6xl content-center gap-10 px-5 py-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:px-10">
      <div className="grid content-start gap-6 lg:pt-6">
        <Wordmark />
        <h1 className="text-[2.3rem] leading-[1.08] font-extrabold tracking-tight text-balance lg:text-[3.1rem]">
          Know Amma took her medicines, without calling three times a day.
        </h1>
        <p className="max-w-[36ch] text-[1.1rem] text-ink-soft">
          One shared list of medicines and doctor visits for the person you care for and everyone who helps. She sees one big button per dose time. The family sees what was taken, what&apos;s running out, and who&apos;s going to the next appointment.
        </p>
        <ul className="grid max-w-md gap-2.5 text-[0.95rem]" aria-label="What it does">
          {[
            [{ shape: "round", colors: ["#F2C94C"] }, "Each medicine drawn as it looks, so she knows it by sight"],
            [{ shape: "capsule", colors: ["#C2332B", "#F2C94C"] }, "Missed doses say what the leaflet says, never medical advice"],
            [{ shape: "oval", colors: ["#F4F4F0"] }, "Works on any phone as an app you add to the home screen"],
          ].map(([look, text]) => (
            <li key={text as string} className="flex items-center gap-3">
              <Pill look={look as never} size={30} />
              {text as string}
            </li>
          ))}
        </ul>
      </div>
      <div className="grid content-start gap-4">
        {signedOut && <Notice title="You're signed out">If you were in a demo circle, it may have been cleared after two days. Start a fresh one below.</Notice>}
        <DemoPicker />
        <EmailSignIn />
        <p className="text-[0.85rem] text-ink-faint">CareCircle is a portfolio project. It helps a family keep track; it doesn&apos;t replace a doctor or pharmacist.</p>
      </div>
    </main>
  );
}
