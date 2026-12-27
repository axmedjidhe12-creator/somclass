import { useTranslation } from "react-i18next";
import { AsyncContent } from "@/components/common/AsyncContent";
import { DetailRow } from "@/components/common/DetailRow";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { useGenerateInvoicesMutation, usePreviewInvoicesQuery } from "@/features/fees/api/feesApiSlice";
import { useMoney } from "@/features/fees/components/useMoney";
import { useApiAction } from "@/hooks/useApiAction";

/** Shows what will be billed before it is. */
export function GenerateInvoices({ period, onClose }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const money = useMoney();
  const query = usePreviewInvoicesQuery({ billingPeriodId: period.id }, { refetchOnMountOrArgChange: true });
  const [generate, { isLoading }] = useGenerateInvoicesMutation();
  const plan = query.isFetching ? null : query.data;

  const confirm = async () => {
    const result = await run(generate({ billing_period_id: period.id }), t("fees.generatedToast"));
    if (result) onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isLoading && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("fees.generateTitle", { name: period.name })}</DialogTitle>
          <DialogDescription>{t("fees.generateHint")}</DialogDescription>
        </DialogHeader>
        <AsyncContent query={query}>
          {(data) => (
            <div className="flex flex-col gap-3 text-sm">
              {data.lines ? (
                <div className="rounded-xl border bg-card px-4 py-1">
                  {data.items
                    .filter(({ lines }) => lines)
                    .map(({ id, name, lines, net }) => (
                      <DetailRow key={id} label={`${name} × ${lines}`} value={money(net)} />
                    ))}
                  {Number(data.discount) ? <DetailRow label={t("fees.discountIncluded")} value={money(data.discount)} /> : null}
                  <DetailRow
                    label={t("fees.forStudents", { count: data.students })}
                    value={<b className="font-semibold">{money(data.net)}</b>}
                  />
                </div>
              ) : (
                <p className="rounded-xl border bg-card p-4">{t(data.items.length ? "fees.nothingToBill" : "fees.noItemsToBill")}</p>
              )}
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                {data.existing ? <li>{t("fees.alreadyBilled", { count: data.existing })}</li> : null}
                {data.late ? <li>{t("fees.lateStudents", { count: data.late })}</li> : null}
                {data.without_class ? <li>{t("fees.withoutClass", { count: data.without_class })}</li> : null}
              </ul>
            </div>
          )}
        </AsyncContent>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            {t("common.cancel")}
          </Button>
          <Button onClick={confirm} disabled={!plan?.lines || isLoading}>
            {isLoading ? <Spinner /> : t("fees.generateDo", { count: plan?.lines ?? 0 })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
