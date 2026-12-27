import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ContentPanel } from "@/components/common/ContentPanel";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useGetClassQuery, useGetClassesQuery, useGetYearsQuery } from "@/features/academics/api/academicsApiSlice";
import { NoActiveYear } from "@/features/academics/components/NoActiveYear";
import { usePromoteStudentsMutation } from "@/features/students/api/studentsApiSlice";
import { useApiAction } from "@/hooks/useApiAction";

const LAST_GRADE = 12;
const ACTIONS = ["promote", "retain", "graduate", "skip"];

const Notice = ({ children }) => (
  <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground">{children}</p>
);

function ClassSelect({ id, label, value, classes, onChange }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} className="w-full" value={value ?? ""} onChange={(event) => onChange(event.target.value)}>
        <NativeSelectOption value="">{t("common.select")}</NativeSelectOption>
        {classes.map((item) => (
          <NativeSelectOption key={item.id} value={item.id}>
            {item.name} ({item.students})
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

/** The decision for each student of one class. */
function Decisions({ source, targets }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const [promote] = usePromoteStudentsMutation();
  // The same section of that grade, or else any class of it
  const suggest = (grade) => {
    const same = targets.filter((item) => item.grade_level === grade);
    return (same.find((item) => item.section === source.section) ?? same[0])?.id;
  };
  const usual = source.grade_level === LAST_GRADE ? "graduate" : "promote";
  const [toClass, setToClass] = useState(() => suggest(source.grade_level + 1));
  const [retainClass, setRetainClass] = useState(() => suggest(source.grade_level));
  // Only the students whose decision is not the usual one
  const [exceptions, setExceptions] = useState({});
  const [confirming, setConfirming] = useState(false);

  const decisions = source.students.map(({ id }) => ({ id, action: exceptions[id] ?? usual }));
  const counts = Object.fromEntries(
    ACTIONS.map((name) => [name, decisions.filter(({ action }) => action === name).length])
  );
  const chosen = decisions.length - counts.skip;
  const ready = chosen > 0 && (!counts.promote || toClass) && (!counts.retain || retainClass);

  const submit = () =>
    run(
      promote({
        from_class_id: source.id,
        to_class_id: counts.promote ? toClass : null,
        retain_class_id: counts.retain ? retainClass : null,
        students: decisions.filter(({ action }) => action !== "skip"),
      }),
      t("promotion.doneToast")
    );

  if (!source.students.length) return <Notice>{t("promotion.allMoved")}</Notice>;
  return (
    <>
      <ContentPanel title={t("promotion.step2")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <ClassSelect
            id="to-class"
            label={t("promotion.toClass")}
            value={toClass}
            classes={targets}
            onChange={setToClass}
          />
          <ClassSelect
            id="retain-class"
            label={t("promotion.retainClass")}
            value={retainClass}
            classes={targets}
            onChange={setRetainClass}
          />
        </div>
      </ContentPanel>
      <ContentPanel title={t("promotion.step3")} description={t("promotion.step3Hint")} bodyClassName="p-0">
        <ul className="divide-y">
          {source.students.map((student, index) => (
            <li key={student.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
              <span>
                <b className="font-medium">{student.full_name}</b>{" "}
                <span className="text-muted-foreground">· {student.student_code}</span>
              </span>
              <NativeSelect
                aria-label={t("promotion.decisionFor", { name: student.full_name })}
                value={decisions[index].action}
                onChange={(event) => setExceptions((current) => ({ ...current, [student.id]: event.target.value }))}
              >
                {ACTIONS.map((action) => (
                  <NativeSelectOption key={action} value={action}>
                    {t(`promotion.action.${action}`)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </li>
          ))}
        </ul>
      </ContentPanel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t("promotion.summary", counts)}</p>
        <Button disabled={!ready} onClick={() => setConfirming(true)}>
          {t("promotion.run", { count: chosen })}
        </Button>
      </div>
      {confirming ? (
        <ConfirmDialog
          title={t("promotion.confirmTitle", { name: source.name })}
          description={`${t("promotion.summary", counts)}. ${t("promotion.confirmHint")}`}
          confirmLabel={t("promotion.run", { count: chosen })}
          onConfirm={submit}
          onClose={() => setConfirming(false)}
        />
      ) : null}
    </>
  );
}

function Source({ classId, targets }) {
  const { currentData, isError, error, refetch } = useGetClassQuery(classId);
  return (
    <AsyncContent query={{ data: currentData, isError, error, refetch }}>
      {(source) => <Decisions source={source} targets={targets} />}
    </AsyncContent>
  );
}

function Promotion({ years, active }) {
  const { t } = useTranslation();
  const earlier = years.filter((year) => year.start_date < active.start_date);
  const [yearId, setYearId] = useState(earlier[0]?.id);
  const [classId, setClassId] = useState("");
  const sources = useGetClassesQuery({ yearId }, { skip: !yearId });
  const targets = useGetClassesQuery({});

  if (!earlier.length) return <Notice>{t("promotion.noEarlierYear", { name: active.name })}</Notice>;
  return (
    <>
      <ContentPanel title={t("promotion.step1")} description={t("promotion.step1Hint", { name: active.name })}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="from-year">{t("years.name")}</Label>
            <NativeSelect
              id="from-year"
              className="w-full"
              value={yearId}
              onChange={(event) => {
                setYearId(event.target.value);
                setClassId("");
              }}
            >
              {earlier.map((year) => (
                <NativeSelectOption key={year.id} value={year.id}>
                  {year.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <ClassSelect
            id="from-class"
            label={t("promotion.fromClass")}
            value={classId}
            classes={sources.currentData ?? []}
            onChange={setClassId}
          />
        </div>
      </ContentPanel>
      {classId ? (
        <AsyncContent query={targets}>
          {(list) => <Source key={classId} classId={classId} targets={list} />}
        </AsyncContent>
      ) : null}
    </>
  );
}

export default function PromotionPage() {
  const { t } = useTranslation();
  const query = useGetYearsQuery();

  return (
    <PageContainer>
      <PageHeader title={t("promotion.title")} description={t("promotion.subtitle")} />
      <AsyncContent query={query}>
        {(years) => {
          const active = years.find((year) => year.is_active);
          return active ? <Promotion key={active.id} years={years} active={active} /> : <NoActiveYear />;
        }}
      </AsyncContent>
    </PageContainer>
  );
}
