import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";

export function SchoolStatus({ status }) {
  const { t } = useTranslation();
  return <Badge variant={status === "active" ? "outline" : "destructive"}>{t(`schools.${status}`)}</Badge>;
}
