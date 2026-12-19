import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** From and to above a report. value: { from, to } */
export function DateRange({ id, value, onChange }) {
  const { t } = useTranslation();
  const change = (name, day) => {
    if (!day) return;
    const next = { ...value, [name]: day };
    // Keep the two in order instead of showing an error
    onChange(next.from > next.to ? { from: day, to: day } : next);
  };
  return (
    <div className="flex gap-3">
      {["from", "to"].map((name) => (
        <div key={name} className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${id}-${name}`}>{t(`activity.${name}`)}</Label>
          <Input
            id={`${id}-${name}`}
            type="date"
            value={value[name]}
            onChange={(event) => change(name, event.target.value)}
          />
        </div>
      ))}
    </div>
  );
}
