import { Link } from "react-router-dom";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// The colour of a card: a light ground, a ring and the label, and the same at night.
// Whole class names, so that Tailwind finds them.
const TONES = {
  sky: { card: "bg-sky-50 ring-sky-200 dark:bg-sky-500/10 dark:ring-sky-500/30", label: "text-sky-700 dark:text-sky-300" },
  orange: {
    card: "bg-orange-50 ring-orange-200 dark:bg-orange-500/10 dark:ring-orange-500/30",
    label: "text-orange-700 dark:text-orange-300",
  },
  violet: {
    card: "bg-violet-50 ring-violet-200 dark:bg-violet-500/10 dark:ring-violet-500/30",
    label: "text-violet-700 dark:text-violet-300",
  },
  amber: {
    card: "bg-amber-50 ring-amber-200 dark:bg-amber-500/10 dark:ring-amber-500/30",
    label: "text-amber-700 dark:text-amber-300",
  },
  emerald: {
    card: "bg-emerald-50 ring-emerald-200 dark:bg-emerald-500/10 dark:ring-emerald-500/30",
    label: "text-emerald-700 dark:text-emerald-300",
  },
  rose: { card: "bg-rose-50 ring-rose-200 dark:bg-rose-500/10 dark:ring-rose-500/30", label: "text-rose-700 dark:text-rose-300" },
  indigo: {
    card: "bg-indigo-50 ring-indigo-200 dark:bg-indigo-500/10 dark:ring-indigo-500/30",
    label: "text-indigo-700 dark:text-indigo-300",
  },
  teal: { card: "bg-teal-50 ring-teal-200 dark:bg-teal-500/10 dark:ring-teal-500/30", label: "text-teal-700 dark:text-teal-300" },
  slate: {
    card: "bg-slate-50 ring-slate-200 dark:bg-slate-500/10 dark:ring-slate-500/30",
    label: "text-slate-600 dark:text-slate-300",
  },
};

/** One number on the dashboard. With `to` it opens the page behind it; `tone` is a key of TONES. */
export function InfoCard({ to, label, icon: Icon, footer, tone, children }) {
  const colour = TONES[tone];
  const card = (
    <Card className={cn("h-full", colour?.card, to && "transition-shadow hover:shadow-md")}>
      <CardHeader>
        <CardDescription className={cn("flex items-center gap-2 font-medium", colour?.label)}>
          <Icon className="size-4" />
          {label}
        </CardDescription>
        <CardTitle className="text-3xl font-bold tabular-nums">{children}</CardTitle>
        {footer ? <p className={cn("text-sm", colour ? "text-foreground/70" : "text-muted-foreground")}>{footer}</p> : null}
      </CardHeader>
    </Card>
  );
  return to ? <Link to={to}>{card}</Link> : card;
}

export const Grid = ({ children }) => <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;

export const Empty = ({ children }) => (
  <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground">{children}</p>
);
