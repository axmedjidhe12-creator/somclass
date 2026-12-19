import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

/** Paging for lists the API cuts into pages. meta: { page, pageSize, total } */
export function Pager({ meta, onPage }) {
  const { t } = useTranslation();
  const { page, total } = meta;
  const pages = Math.max(1, Math.ceil(total / meta.pageSize));

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-sm text-muted-foreground">
        {t("table.total", { count: total })} · {t("table.pageOf", { page, pages })}
      </span>
      <div className="flex gap-2">
        <Button variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          {t("table.previous")}
        </Button>
        <Button variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          {t("table.next")}
        </Button>
      </div>
    </div>
  );
}
