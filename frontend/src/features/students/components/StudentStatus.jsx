import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";

export function StudentStatus({ status }) {
  const { t } = useTranslation();
  return <Badge variant={status === "active" ? "outline" : "secondary"}>{t(`students.status.${status}`)}</Badge>;
}
