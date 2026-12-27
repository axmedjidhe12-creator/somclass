import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DownloadIcon } from "lucide-react";
import { FilterSelect } from "@/components/common/FilterSelect";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useGetYearsQuery } from "@/features/academics/api/academicsApiSlice";
import { useExportDataMutation } from "@/features/schools/api/schoolsApiSlice";
import { useApiAction } from "@/hooks/useApiAction";

const DATASETS = ["students", "parents", "invoices", "payments", "grades", "attendance"];

export default function DataExportPage() {
  const { t, i18n } = useTranslation();
  const run = useApiAction();
  const years = useGetYearsQuery();
  const [yearId, setYear] = useState("");
  const [exportData, { isLoading, originalArgs }] = useExportDataMutation();

  return (
    <PageContainer>
      <PageHeader title={t("nav.export")} description={t("export.subtitle")} />
      {years.data?.length ? (
        <FilterSelect
          id="export-year"
          className="sm:w-64"
          label={t("years.name")}
          value={yearId || years.data.find(({ is_active: active }) => active)?.id || ""}
          onChange={setYear}
          options={years.data.map(({ id, name }) => ({ value: id, label: name }))}
        />
      ) : null}
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {DATASETS.map((dataset) => (
          <li key={dataset} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
            <div className="min-w-0">
              <p className="font-medium">{t(`nav.${dataset}`)}</p>
              <p className="text-muted-foreground">{t(`export.${dataset}`)}</p>
            </div>
            <Button
              variant="outline"
              disabled={isLoading}
              aria-label={`${t(`nav.${dataset}`)}: Excel`}
              onClick={() => run(exportData({ dataset, yearId, lang: i18n.language }))}
            >
              {isLoading && originalArgs.dataset === dataset ? <Spinner /> : <DownloadIcon />}
              Excel
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">{t("export.hint")}</p>
    </PageContainer>
  );
}
