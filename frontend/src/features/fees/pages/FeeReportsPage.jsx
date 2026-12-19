import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DownloadIcon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useExportReportMutation,
  useGetClassReportQuery,
  useGetDailyReportQuery,
  useGetPeriodReportQuery,
  useGetPeriodsQuery,
} from "@/features/fees/api/feesApiSlice";
import { FilterSelect, Money } from "@/features/fees/components/feeUi";
import { today } from "@/features/fees/utils/payment";
import { useApiAction } from "@/hooks/useApiAction";

const METHODS = ["cash", "bank", "mobile_money"];
const AMOUNTS = { gross: "gross", discount: "discount", net: "expected", paid: "collected", outstanding: "remaining" };

/** A table with a total row. columns: [{ key, label, plain }] */
function ReportTable({ first, columns, rows, totals, empty }) {
  const { t } = useTranslation();
  if (!rows.length) return <p className="rounded-lg border p-8 text-center text-muted-foreground">{empty}</p>;
  const cells = (row) =>
    columns.map(({ key, plain }) => (
      <TableCell key={key}>{plain ? <span className="block text-right tabular-nums">{row[key]}</span> : <Money value={row[key]} />}</TableCell>
    ));
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader className="bg-muted/50">
          <TableRow>
            <TableHead>{first}</TableHead>
            {columns.map(({ key, label }) => (
              <TableHead key={key} className="text-right">
                {label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id ?? "none"}>
              <TableCell className="font-medium">{row.name ?? t("students.withoutClass")}</TableCell>
              {cells(row)}
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>{t("fees.total")}</TableCell>
            {cells(totals)}
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  );
}

function ExportButton(params) {
  const { i18n } = useTranslation();
  const run = useApiAction();
  const [exportReport, { isLoading }] = useExportReportMutation();
  return (
    <Button variant="outline" disabled={isLoading} onClick={() => run(exportReport({ ...params, lang: i18n.language }))}>
      <DownloadIcon />
      Excel
    </Button>
  );
}

const Bar = ({ children }) => <div className="flex flex-wrap items-end justify-between gap-3">{children}</div>;

function Daily() {
  const { t } = useTranslation();
  const [days, setDays] = useState({ from: today(), to: today() });
  const query = useGetDailyReportQuery(days);

  return (
    <>
      <Bar>
        <div className="flex gap-3">
          {["from", "to"].map((name) => (
            <div key={name} className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`daily-${name}`}>{t(`activity.${name}`)}</Label>
              <Input
                id={`daily-${name}`}
                type="date"
                value={days[name]}
                onChange={({ target: { value } }) =>
                  value &&
                  setDays((current) => {
                    const next = { ...current, [name]: value };
                    // Keep the two in order instead of showing an error
                    return next.from > next.to ? { from: value, to: value } : next;
                  })
                }
              />
            </div>
          ))}
        </div>
        <ExportButton report="daily" {...days} />
      </Bar>
      <p className="text-sm text-muted-foreground">{t("fees.dailyHint")}</p>
      <AsyncContent query={query}>
        {({ rows, totals, cancelled }) => (
          <>
            <ReportTable
              first={t("fees.cashier")}
              rows={rows}
              totals={totals}
              empty={t("fees.noPayments")}
              columns={[
                { key: "payments", label: t("fees.receipts"), plain: true },
                ...METHODS.map((key) => ({ key, label: t(`fees.method.${key}`) })),
                { key: "total", label: t("fees.total") },
              ]}
            />
            {cancelled.payments ? (
              <p className="flex gap-1 text-sm text-muted-foreground">
                {t("fees.cancelledCount", { count: cancelled.payments })} <Money value={cancelled.total} />
              </p>
            ) : null}
          </>
        )}
      </AsyncContent>
    </>
  );
}

const useAmountColumns = () => {
  const { t } = useTranslation();
  return [
    { key: "students", label: t("nav.students"), plain: true },
    ...Object.entries(AMOUNTS).map(([key, label]) => ({ key, label: t(`fees.${label}`) })),
  ];
};

function ByPeriod() {
  const { t } = useTranslation();
  const query = useGetPeriodReportQuery({});
  const columns = useAmountColumns();
  return (
    <>
      <Bar>
        <p className="text-sm text-muted-foreground">{t("fees.byPeriodHint")}</p>
        <ExportButton report="period" />
      </Bar>
      <AsyncContent query={query}>
        {({ rows, totals }) => (
          <ReportTable
            first={t("fees.period")}
            columns={columns}
            rows={rows}
            totals={{ ...totals, students: "" }}
            empty={t("fees.noPeriods")}
          />
        )}
      </AsyncContent>
    </>
  );
}

function ByClass() {
  const { t } = useTranslation();
  const [billingPeriodId, setPeriod] = useState("");
  const periods = useGetPeriodsQuery({});
  const query = useGetClassReportQuery({ billingPeriodId });
  const columns = useAmountColumns();
  return (
    <>
      <Bar>
        <FilterSelect
          id="class-period"
          className="w-full sm:w-64"
          label={t("fees.period")}
          value={billingPeriodId}
          onChange={setPeriod}
          options={[
            { value: "", label: t("fees.wholeYear") },
            ...(periods.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
          ]}
        />
        <ExportButton report="by-class" billingPeriodId={billingPeriodId} />
      </Bar>
      <AsyncContent query={query}>
        {({ rows, totals }) => (
          <ReportTable
            first={t("students.class")}
            columns={columns}
            rows={rows}
            totals={{ ...totals, students: "" }}
            empty={t("fees.noInvoices")}
          />
        )}
      </AsyncContent>
    </>
  );
}

const REPORTS = { daily: Daily, byPeriod: ByPeriod, byClass: ByClass };

export default function FeeReportsPage() {
  const { t } = useTranslation();
  return (
    <PageContainer variant="full">
      <PageHeader title={t("nav.feeReports")} description={t("fees.reportsSubtitle")} />
      <Tabs defaultValue="daily">
        <TabsList className="max-w-full overflow-x-auto">
          {Object.keys(REPORTS).map((name) => (
            <TabsTrigger key={name} value={name}>
              {t(`fees.reports.${name}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {Object.entries(REPORTS).map(([name, Report]) => (
          <TabsContent key={name} value={name} className="flex flex-col gap-4 pt-2">
            <Report />
          </TabsContent>
        ))}
      </Tabs>
    </PageContainer>
  );
}
