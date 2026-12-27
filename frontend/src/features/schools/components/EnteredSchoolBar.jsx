import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { LogOutIcon, ShieldCheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { selectCurrentUser, switchSchool } from "@/features/auth/store/authSlice";

/** Reminds a Super Admin that they are inside a school, and takes them out. */
export function EnteredSchoolBar() {
  const { t } = useTranslation();
  const user = useSelector(selectCurrentUser);
  if (!user?.entered_school) return null;

  return (
    <div className="flex flex-wrap items-center gap-3 mx-4 mt-3 rounded-xl bg-primary/25 px-4 py-2 text-sm text-foreground md:mx-6">
      <ShieldCheckIcon className="size-4 shrink-0 text-primary-ink" />
      <p className="min-w-0 flex-1">{t("schools.insideAs", { name: user.school.name })}</p>
      <Button size="sm" variant="outline" onClick={() => switchSchool(null, `/platform/schools/${user.school.id}`)}>
        <LogOutIcon />
        {t("schools.leave")}
      </Button>
    </div>
  );
}
