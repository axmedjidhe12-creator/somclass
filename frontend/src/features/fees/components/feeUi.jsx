import { useTranslation } from "react-i18next";
import { useMoney } from "@/features/fees/components/useMoney";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";

/** An amount in a table, right-aligned so the digits line up. */
export function Money({ value, className }) {
  const money = useMoney();
  return <span className={cn("block text-right whitespace-nowrap tabular-nums", className)}>{money(value)}</span>;
}

export const MoneyHeader = ({ children }) => <span className="block text-right">{children}</span>;

const VARIANTS = { paid: "default", partial: "secondary", unpaid: "outline", void: "destructive", cancelled: "destructive", valid: "outline" };

/** Of an invoice line or a payment. */
export function FeeStatus({ status }) {
  const { t } = useTranslation();
  return <Badge variant={VARIANTS[status]}>{t(`fees.status.${status}`)}</Badge>;
}

/** A labelled select above a list. options: [{ value, label }] */
export function FilterSelect({ id, label, value, onChange, options, className }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} className="w-full" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

/** Totals above a list. figures: [{ label, value, strong }] */
export function Figures({ figures }) {
  const money = useMoney();
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
      {figures.map(({ label, value, strong }) => (
        <div key={label} className="bg-background px-4 py-3 last:odd:col-span-2 sm:last:odd:col-span-1">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className={cn("text-lg tabular-nums", strong ? "font-semibold" : "font-medium")}>{money(value)}</dd>
        </div>
      ))}
    </dl>
  );
}
