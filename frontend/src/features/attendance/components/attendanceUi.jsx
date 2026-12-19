import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { MessageCircleIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { STATUSES, TONES } from "@/features/attendance/utils/statuses";
import { selectCurrentUser } from "@/features/auth/store/authSlice";
import { formatDate, whatsappLink } from "@/lib/format";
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

/** Opens WhatsApp with a message to the parent; the user sends it. kind: absent, late or often */
export function TellParent({ kind, student, date }) {
  const { t } = useTranslation();
  const school = useSelector(selectCurrentUser).school?.name;
  if (!student.parent) return null;
  const text = t(`attendance.message.${kind}`, {
    school,
    parent: student.parent.name,
    name: student.full_name,
    date: formatDate(date),
    count: student.absent,
  });
  return (
    <Button
      variant="outline"
      nativeButton={false}
      render={<a href={whatsappLink(student.parent.phone, text)} target="_blank" rel="noreferrer" />}
    >
      <MessageCircleIcon />
      {t("attendance.tellParent")}
    </Button>
  );
}
