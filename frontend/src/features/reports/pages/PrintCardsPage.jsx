import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeftIcon, PrinterIcon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useGetClassCardsQuery, useGetStudentCardQuery } from "@/features/reports/api/reportsApiSlice";
import { ReportCards } from "@/features/reports/components/ReportCard";
import { useBranding } from "@/hooks/useBranding";
import { LANGUAGES } from "@/i18n";

/** The cards can be in another language than the app. */
function CardsIn({ language, ...props }) {
  const { t } = useTranslation("translation", { lng: language });
  return <ReportCards {...props} t={t} />;
}

/**
 * Report cards as they are printed, or saved as one PDF from the print window:
 * ?student=5&term=2 for one, ?class=1&term=2 for a whole class.
 */
export default function PrintCardsPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const studentId = params.get("student");
  const classId = params.get("class");
  const termId = params.get("term") ?? "";
  const ofClass = useGetClassCardsQuery({ classId, termId }, { skip: Boolean(studentId) });
  const ofStudent = useGetStudentCardQuery({ studentId, termId }, { skip: !studentId });
  const query = studentId ? ofStudent : ofClass;
  const color = useBranding().colors.light.primary;
  const [chosen, setChosen] = useState(null);

  return (
    <main className="min-h-svh bg-muted p-4 print:min-h-0 print:bg-white print:p-0">
      <style>{"@media print { @page { size: A4; margin: 12mm; } html, body { background: #fff !important; } }"}</style>
      <AsyncContent query={query}>
        {(data) => {
          const language = chosen ?? data.school.language;
          return (
            <>
              <div className="mx-auto mb-4 flex max-w-[186mm] flex-wrap items-center justify-between gap-2 print:hidden">
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={
                    <Link to={studentId ? `/students/${studentId}/grades` : `/report-cards?class=${classId}&term=${termId}`} />
                  }
                >
                  <ArrowLeftIcon />
                  {t("common.back")}
                </Button>
                <ToggleGroup
                  aria-label={t("common.language")}
                  className="bg-background"
                  variant="outline"
                  spacing={0}
                  value={[language]}
                  onValueChange={([value]) => value && setChosen(value)}
                >
                  {LANGUAGES.map(({ code, label }) => (
                    <ToggleGroupItem key={code} value={code}>
                      {label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <Button onClick={() => window.print()} disabled={!data.cards.length}>
                  <PrinterIcon />
                  {t("table.print")}
                </Button>
              </div>
              <p className="mx-auto mb-4 max-w-[186mm] text-sm text-muted-foreground print:hidden">{t("reports.printHint")}</p>
              <div className="flex flex-col gap-6 print:block" lang={language}>
                <CardsIn language={language} data={data} color={color} />
              </div>
            </>
          );
        }}
      </AsyncContent>
    </main>
  );
}
