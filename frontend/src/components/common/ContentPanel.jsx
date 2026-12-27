import { cn } from "@/lib/utils";

/** A white panel with its title in a dark bar, as the header of a table. */
export function ContentPanel({
  title,
  description,
  children,
  className,
  bodyClassName,
  headerClassName,
}) {
  return (
    <div data-slot="content-panel" className={cn("overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm", className)}>
      {title ? (
        <div
          className={cn(
            "bg-sidebar px-4 py-3 text-sidebar-foreground",
            headerClassName
          )}
        >
          <h3 className="text-sm font-semibold">{title}</h3>
          {description ? (
            <p className="text-xs opacity-80">{description}</p>
          ) : null}
        </div>
      ) : null}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </div>
  );
}
