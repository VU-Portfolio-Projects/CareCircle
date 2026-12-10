import { dateLabel, dayLetter, timeFromHHMM } from "@/lib/format";
import { STATUS } from "@/lib/status";
import type { MedicineView } from "@/lib/types";
import { cx } from "./ui";

/** Seven days by dose time: one mark per dose. Shape and colour both carry the status, so it works in greyscale. */
export function Week({ week }: { week: MedicineView["week"] }) {
  const times = [...new Set(week.flatMap((d) => d.doses.map((x) => x.time)))].sort();
  const all = week.flatMap((d) => d.doses);
  const taken = all.filter((x) => x.status === "taken" || x.status === "taken_late").length;
  const missed = all.filter((x) => x.status === "missed").length;
  return (
    <table className="w-full table-fixed border-separate border-spacing-1 text-center">
      <caption className="sr-only">
        Last 7 days: {taken} taken, {missed} not taken.
      </caption>
      <thead>
        <tr>
          <th scope="col" className="w-16">
            <span className="sr-only">Time</span>
          </th>
          {week.map((d) => (
            <th key={d.date} scope="col" className="text-[0.75rem] font-bold text-ink-faint">
              <abbr title={dateLabel(d.date)} className="no-underline">
                {dayLetter(d.date)}
              </abbr>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {times.map((t) => (
          <tr key={t}>
            <th scope="row" className="text-left text-[0.75rem] font-normal tabular text-ink-faint">
              {timeFromHHMM(t).replace(":00", "")}
            </th>
            {week.map((d) => {
              const dose = d.doses.find((x) => x.time === t);
              if (!dose) return <td key={d.date} />;
              const s = STATUS[dose.status];
              const filled = dose.status === "taken" || dose.status === "taken_late";
              return (
                <td key={d.date}>
                  <span
                    title={s.label}
                    className={cx(
                      "mx-auto grid size-5 place-items-center border-2 text-[0.7rem] leading-none font-bold",
                      dose.status === "missed" ? "rounded-[4px] border-missed bg-missed-soft text-missed" : "rounded-full",
                      filled && (dose.status === "taken" ? "border-taken bg-taken" : "border-late bg-late"),
                      dose.status === "skipped" && "border-line-strong text-ink-soft",
                      (dose.status === "upcoming" || dose.status === "due") && "border-line border-dashed",
                    )}
                  >
                    <span aria-hidden>{dose.status === "missed" ? "!" : dose.status === "skipped" ? "–" : ""}</span>
                    <span className="sr-only">{s.label}</span>
                  </span>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
