import { Link } from "react-router-dom";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** One number on the dashboard. With `to` it opens the page behind it. */
export function InfoCard({ to, label, icon: Icon, footer, children }) {
  const card = (
    <Card className={cn("h-full", to && "transition-all hover:ring-foreground/20")}>
      <CardHeader>
        <CardDescription className="flex items-center gap-2">
          <Icon className="size-4" />
          {label}
        </CardDescription>
        <CardTitle className="text-3xl font-semibold tabular-nums">{children}</CardTitle>
        {footer ? <p className="text-sm text-muted-foreground">{footer}</p> : null}
      </CardHeader>
    </Card>
  );
  return to ? <Link to={to}>{card}</Link> : card;
}

export const Grid = ({ children }) => <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;

export const Empty = ({ children }) => (
  <p className="rounded-lg border p-8 text-center text-muted-foreground">{children}</p>
);
