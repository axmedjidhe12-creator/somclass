import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";

export function StudentStatus({ status }) {
  const { t } = useTranslation();
  return <Badge variant={status === "active" ? "success" : "secondary"}>{t(`students.status.${status}`)}</Badge>;
}
