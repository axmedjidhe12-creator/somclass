import { useTranslation } from "react-i18next";
import { useMoney } from "@/features/fees/components/useMoney";
import { cn } from "@/lib/utils";

/** "Owes 500 ETB", "paid in advance" below zero, or "owes nothing". */
export function Balance({ value, className }) {
  const { t } = useTranslation();
  const money = useMoney();
  const amount = Number(value);
  const key = amount > 0 ? "owes" : amount < 0 ? "hasCredit" : "owesNothing";
  return (
    <p className={cn("text-sm font-medium", amount > 0 && "text-destructive", className)}>
      {t(`fees.${key}`, { amount: money(Math.abs(amount)) })}
    </p>
  );
}
