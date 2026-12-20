import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AsyncContent } from "@/components/common/AsyncContent";
import { DateRange } from "@/components/common/DateRange";
import { FilterSelect } from "@/components/common/FilterSelect";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useGetClassesQuery } from "@/features/academics/api/academicsApiSlice";
import { useGetAbsenteesQuery, useGetAttendanceRatesQuery } from "@/features/attendance/api/attendanceApiSlice";
import { TellParent } from "@/features/attendance/components/attendanceUi";
import { STATUSES, percent } from "@/features/attendance/utils/statuses";
import { today } from "@/lib/format";

const Empty = ({ children }) => <p className="rounded-lg border p-8 text-center text-muted-foreground">{children}</p>;

function Rates({ days }) {
  const { t } = useTranslation();
  const query = useGetAttendanceRatesQuery(days);
  const cells = (row) => (
    <>
      <TableCell className="text-right font-semibold tabular-nums">{percent(row.rate)}</TableCell>
      {STATUSES.map((status) => (
        <TableCell key={status} className="text-right tabular-nums">
          {row[status]}
        </TableCell>
      ))}
      <TableCell className="text-right tabular-nums">{row.days}</TableCell>
    </>
  );

  return (
    <AsyncContent query={query}>
      {({ rows, totals }) =>
        rows.length ? (
          <>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead>{t("students.class")}</TableHead>
                    <TableHead className="text-right">{t("attendance.rate")}</TableHead>
                    {STATUSES.map((status) => (
                      <TableHead key={status} className="text-right">
                        {t(`attendance.status.${status}`)}
                      </TableHead>
                    ))}
                    <TableHead className="text-right">{t("attendance.days")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">{row.name}</TableCell>
                      {cells(row)}
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell>{t("attendance.total")}</TableCell>
                    {cells(totals)}
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
            <p className="text-sm text-muted-foreground">{t("attendance.rateHint")}</p>
          </>
        ) : (
          <Empty>{t("attendance.noneTaken")}</Empty>
        )
      }
    </AsyncContent>
  );
}

function Absentees({ days }) {
  const { t } = useTranslation();
  const [filters, setFilters] = useState({ classId: "", min: "3" });
  const classes = useGetClassesQuery({});
  const query = useGetAbsenteesQuery({ ...days, ...filters });
  const set = (name) => (value) => setFilters((current) => ({ ...current, [name]: value }));

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:flex">
        <FilterSelect
          id="absent-min"
          className="sm:w-48"
          label={t("attendance.absentAtLeast")}
          value={filters.min}
          onChange={set("min")}
          options={[1, 2, 3, 5, 10].map((value) => ({ value, label: t("attendance.times", { count: value }) }))}
        />
        <FilterSelect
          id="absent-class"
          className="sm:w-48"
          label={t("students.class")}
          value={filters.classId}
          onChange={set("classId")}
          options={[
            { value: "", label: t("attendance.allClasses") },
            ...(classes.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
          ]}
        />
      </div>
      <AsyncContent query={query}>
        {({ rows }) =>
          rows.length ? (
            <ul className="divide-y overflow-hidden rounded-lg border">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <Link to={`/students/${row.id}/attendance`} className="font-medium hover:underline">
                      {row.full_name}
                    </Link>
                    <p className="text-muted-foreground">
                      {row.class_name} · {t("attendance.rate")} {percent(row.rate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <b className="font-semibold">{t("attendance.absentTimes", { count: row.absent })}</b>
                    <TellParent template="often_absent" student={row} {...days} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{t("attendance.noAbsentees")}</Empty>
          )
        }
      </AsyncContent>
    </>
  );
}

const REPORTS = { rates: Rates, absentees: Absentees };

export default function AttendanceReportsPage() {
  const { t } = useTranslation();
  // This month, until something else is chosen
  const [days, setDays] = useState(() => ({ from: `${today().slice(0, 7)}-01`, to: today() }));

  return (
    <PageContainer>
      <PageHeader title={t("nav.attendanceReports")} description={t("attendance.reportsSubtitle")} />
      <DateRange id="attendance" value={days} onChange={setDays} />
      <Tabs defaultValue="rates">
        <TabsList>
          {Object.keys(REPORTS).map((name) => (
            <TabsTrigger key={name} value={name}>
              {t(`attendance.reports.${name}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {Object.entries(REPORTS).map(([name, Report]) => (
          <TabsContent key={name} value={name} className="flex flex-col gap-4 pt-2">
            <Report days={days} />
          </TabsContent>
        ))}
      </Tabs>
    </PageContainer>
  );
}
