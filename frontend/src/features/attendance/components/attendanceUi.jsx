import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { STATUSES, TONES } from "@/features/attendance/utils/statuses";
import { MessageButton } from "@/features/messages/components/MessageButton";
import { cn } from "@/lib/utils";

export function AttendanceStatus({ status }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        TONES[status] ?? "bg-muted text-muted-foreground"
      )}
    >
      {t(status ? `attendance.status.${status}` : "attendance.notTaken")}
    </span>
  );
}

/** How often each status occurred, e.g. in a class or a month. */
export function StatusCounts({ counts, className }) {
  const { t } = useTranslation();
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-1 text-sm", className)}>
      {STATUSES.map((status) => (
        <li key={status} className="flex items-center gap-1.5 whitespace-nowrap">
          <span className={cn("size-2.5 rounded-full", TONES[status])} />
          {t(`attendance.status.${status}`)} <b className="font-semibold tabular-nums">{counts[status]}</b>
        </li>
      ))}
    </ul>
  );
}

export function DayInput({ value, onChange }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="attendance-date">{t("attendance.date")}</Label>
      <Input
        id="attendance-date"
        type="date"
        className="w-44"
        value={value}
        onChange={(event) => event.target.value && onChange(event.target.value)}
      />
    </div>
  );
}

/** Why there is no school: a holiday or the weekend. */
export function ClosedNotice({ closed }) {
  const { t } = useTranslation();
  if (!closed) return null;
  return (
    <p className="rounded-lg border bg-muted/50 px-4 py-3 text-sm">
      {t(`attendance.closed.${closed.type}`, { name: closed.name })}
    </p>
  );
}

/** A message to the parent. about: { template, date } or, for often_absent, { template, from, to } */
export function TellParent({ student, ...about }) {
  const { t } = useTranslation();
  if (!student.parent) return null;
  return (
    <MessageButton message={{ title: student.parent.name, student_id: student.id, ...about }}>
      {t("attendance.tellParent")}
    </MessageButton>
  );
}
