import { useTranslation } from "react-i18next";
import { errorMessage } from "@/i18n";
import { ErrorAlert } from "@/components/error-alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/** The loading and error states of a query; `children(data)` once it is there. */
export function AsyncContent({ query, children }) {
  const { t } = useTranslation();

  if (query.data !== undefined) return children(query.data);
  if (query.isError) {
    return (
      <div className="flex flex-col items-start gap-3">
        <ErrorAlert title={t("common.loadFailed")} description={errorMessage(query.error)} />
        <Button variant="outline" onClick={query.refetch}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex justify-center py-12">
      <Spinner />
    </div>
  );
}
