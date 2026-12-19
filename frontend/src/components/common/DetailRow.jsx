export function DetailRow({ label, value }) {
  return (
    <div className="flex flex-col gap-0.5 border-b py-2 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
      <span className="text-sm wrap-break-word sm:text-right">{value || "—"}</span>
    </div>
  );
}
