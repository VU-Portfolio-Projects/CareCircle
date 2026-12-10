"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Wordmark } from "./Logo";
import { cx } from "./ui";

const ICON: Record<string, ReactNode> = {
  today: (
    <>
      <circle cx={12} cy={12} r={9} />
      <path d="M12 7v5l3 2" />
    </>
  ),
  medicines: (
    <>
      <rect x={3} y={8} width={18} height={8} rx={4} transform="rotate(-35 12 12)" />
      <path d="M9.2 7.6l5.6 8.8" />
    </>
  ),
  visits: (
    <>
      <rect x={3} y={5} width={18} height={16} rx={3} />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  updates: (
    <>
      <circle cx={8} cy={8} r={3} />
      <circle cx={17} cy={9} r={2.4} />
      <path d="M2.5 20c.6-3.4 2.8-5.3 5.5-5.3s4.9 1.9 5.5 5.3M15 14.6c2.6.1 4.3 2 4.8 5.4" />
    </>
  ),
  you: (
    <>
      <circle cx={12} cy={8} r={4} />
      <path d="M4 21c1-4.2 4-6.5 8-6.5s7 2.3 8 6.5" />
    </>
  ),
};

/**
 * Bottom tab bar on phones, a left rail on wide screens. The person being
 * cared for gets three tabs instead of five.
 */
export function Nav({ patient }: { patient: boolean }) {
  const path = usePathname();
  const tabs = [
    ["today", "Today"],
    ...(patient ? [] : [["medicines", "Medicines"]]),
    ["visits", "Visits"],
    ...(patient ? [] : [["updates", "Updates"]]),
    ["you", "You"],
  ] as const;
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:sticky lg:top-0 lg:h-dvh lg:border-t-0 lg:border-r lg:bg-surface lg:pb-0"
    >
      <div className="hidden px-6 pt-7 pb-8 lg:block">
        <Wordmark />
      </div>
      <ul className="mx-auto flex max-w-xl justify-around lg:max-w-none lg:flex-col lg:gap-1 lg:px-3">
        {tabs.map(([href, label]) => {
          const on = path === `/${href}` || path.startsWith(`/${href}/`);
          return (
            <li key={href} className="flex-1 lg:flex-none">
              <Link
                href={`/${href}`}
                aria-current={on ? "page" : undefined}
                className={cx(
                  "flex min-h-16 flex-col items-center justify-center gap-0.5 text-[0.8rem] font-bold lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-4 lg:text-base",
                  on ? "text-brand lg:bg-brand-soft" : "text-ink-faint hover:text-ink lg:hover:bg-sunken",
                )}
              >
                <svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden>
                  {ICON[href]}
                </svg>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
