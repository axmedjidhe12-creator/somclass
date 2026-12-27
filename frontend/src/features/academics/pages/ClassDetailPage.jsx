import { useState } from "react";
import { useSelector } from "react-redux";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ContentPanel } from "@/components/common/ContentPanel";
import { DetailRow } from "@/components/common/DetailRow";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  useAddClassSubjectsMutation,
  useAssignTeacherMutation,
  useGetClassQuery,
  useGetSubjectsQuery,
  useGetTeachersQuery,
  useRemoveClassSubjectMutation,
} from "@/features/academics/api/academicsApiSlice";
import { useClassForm, useGradeLabel } from "@/features/academics/components/useClassForm";
import { selectCurrentUser } from "@/features/auth/store/authSlice";
import { useGetTemplatesQuery } from "@/features/grading/api/gradingApiSlice";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";

function AddSubjectsDialog({ item, onClose }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const query = useGetSubjectsQuery();
  const [addSubjects, { isLoading }] = useAddClassSubjectsMutation();
  const [chosen, setChosen] = useState(() => new Set());
  const taught = new Set(item.class_subjects.map(({ subject }) => subject.id));

  const toggle = (id) =>
    setChosen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const save = async () => {
    const result = await run(addSubjects({ classId: item.id, subject_ids: [...chosen] }), t("common.saved"));
    if (result) onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("classes.addSubjects")}</DialogTitle>
          <DialogDescription>{item.name}</DialogDescription>
        </DialogHeader>
        <AsyncContent query={query}>
          {(subjects) => {
            const free = subjects.filter(({ id, is_active: active }) => active && !taught.has(id));
            if (!free.length) return <p className="text-muted-foreground">{t("classes.noMoreSubjects")}</p>;
            return (
              <div className="flex flex-col">
                {free.map(({ id, name }) => (
                  <Label key={id} className="flex items-center gap-3 py-2 font-normal">
                    <Checkbox checked={chosen.has(id)} onCheckedChange={() => toggle(id)} />
                    {name}
                  </Label>
                ))}
              </div>
            );
          }}
        </AsyncContent>
        <DialogFooter>
          <Button disabled={!chosen.size || isLoading} onClick={save}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Whose grades this user may open: the office all, a teacher the own, a class teacher those of the class. */
function useMayOpenGrades(item) {
  const user = useSelector(selectCurrentUser);
  const { canAccess } = usePermissions();
  return (row) =>
    canAccess(["grades.publish"]) ||
    (canAccess(["grades.enter"]) &&
      (row.teacher_id === user.id || (user.role_key === "class_teacher" && item.class_teacher_id === user.id)));
}

function ClassSubjects({ item, canAssign }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const mayOpenGrades = useMayOpenGrades(item);
  const templates = useGetTemplatesQuery(undefined, { skip: !canAssign });
  // With one template there is nothing to choose
  const canChoose = canAssign && templates.data?.length > 1;
  const teachers = useGetTeachersQuery(undefined, { skip: !canAssign });
  const [assignTeacher] = useAssignTeacherMutation();
  const [removeSubject] = useRemoveClassSubjectMutation();
  const [toRemove, setToRemove] = useState(null);

  if (!item.class_subjects.length) return <p className="p-4 text-sm text-muted-foreground">{t("classes.noSubjects")}</p>;
  return (
    <>
      <ul className="divide-y">
        {item.class_subjects.map((row) => (
          <li key={row.id} className="flex items-center gap-3 px-4 py-2">
            <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              {item.year.is_active && mayOpenGrades(row) ? (
                <Link to={`/grades/${row.id}`} className="text-sm font-medium hover:underline">
                  {row.subject.name}
                </Link>
              ) : (
                <span className="text-sm font-medium">{row.subject.name}</span>
              )}
              {canChoose ? (
                <NativeSelect
                  aria-label={t("classes.templateOf", { subject: row.subject.name })}
                  className="w-full sm:ml-auto sm:w-48"
                  value={row.grading_template_id ?? ""}
                  onChange={(event) =>
                    run(assignTeacher({ id: row.id, grading_template_id: event.target.value }), t("common.saved"))
                  }
                >
                  <NativeSelectOption value="">{t("classes.usualTemplate")}</NativeSelectOption>
                  {templates.data.map(({ id, name }) => (
                    <NativeSelectOption key={id} value={id}>
                      {name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : null}
              {canAssign ? (
                <NativeSelect
                  aria-label={t("classes.teacherOf", { subject: row.subject.name })}
                  className="w-full sm:w-64"
                  value={row.teacher_id ?? ""}
                  onChange={(event) =>
                    run(assignTeacher({ id: row.id, teacher_id: event.target.value }), t("common.saved"))
                  }
                >
                  <NativeSelectOption value="">{t("classes.noTeacher")}</NativeSelectOption>
                  {/* Also one who can no longer teach, until somebody replaces them */}
                  {row.teacher_id && !teachers.data?.some(({ id }) => id === row.teacher_id) ? (
                    <NativeSelectOption value={row.teacher_id}>{row.teacher}</NativeSelectOption>
                  ) : null}
                  {teachers.data?.map(({ id, name }) => (
                    <NativeSelectOption key={id} value={id}>
                      {name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : (
                <span className="text-sm text-muted-foreground">{row.teacher ?? t("classes.noTeacher")}</span>
              )}
            </div>
            {canAssign ? (
              <Button variant="ghost" size="icon" onClick={() => setToRemove(row)}>
                <Trash2Icon />
                <span className="sr-only">{t("classes.removeSubject", { subject: row.subject.name })}</span>
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {toRemove ? (
        <ConfirmDialog
          title={t("classes.removeSubjectTitle", { subject: toRemove.subject.name, name: item.name })}
          description={t("classes.removeSubjectHint")}
          confirmLabel={t("common.remove")}
          destructive
          onConfirm={() => run(removeSubject(toRemove.id), t("common.saved"))}
          onClose={() => setToRemove(null)}
        />
      ) : null}
    </>
  );
}

export default function ClassDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const query = useGetClassQuery(id);
  const gradeLabel = useGradeLabel();
  const { canAccess } = usePermissions();
  const { openForm, classDialog } = useClassForm();
  const [adding, setAdding] = useState(false);
  const canAssign = canAccess(["academics.assignments.manage"]);
  const item = query.data;

  return (
    <PageContainer>
      <PageHeader title={item ? t("classes.detailTitle", { name: item.name }) : t("classes.title")} backTo="/academics/classes">
        {item && canAccess(["academics.classes.manage"]) ? (
          <Button onClick={() => openForm(item)}>
            <PencilIcon />
            {t("common.edit")}
          </Button>
        ) : null}
      </PageHeader>
      <AsyncContent query={query}>
        {(found) => (
          <>
            <ContentPanel bodyClassName="py-2">
              <DetailRow label={t("years.name")} value={found.year.name} />
              <DetailRow label={t("classes.grade")} value={gradeLabel(found.grade_level)} />
              <DetailRow label={t("classes.teacher")} value={found.class_teacher} />
              <DetailRow label={t("classes.capacity")} value={found.capacity ?? t("classes.noLimit")} />
            </ContentPanel>
            <section className="overflow-hidden rounded-xl border bg-card">
              <div className="flex items-center justify-between gap-3 border-b bg-muted/50 px-4 py-2">
                <h2 className="text-sm font-semibold">{t("classes.subjectsTitle")}</h2>
                {canAssign ? (
                  <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
                    <PlusIcon />
                    {t("classes.addSubjects")}
                  </Button>
                ) : null}
              </div>
              <ClassSubjects item={found} canAssign={canAssign} />
            </section>
            {canAccess(["students.view"]) ? (
              <ContentPanel title={t("classes.studentsTitle", { count: found.students.length })} bodyClassName="p-0">
                {found.students.length ? (
                  <ol className="divide-y">
                    {found.students.map((student, index) => (
                      <li key={student.id}>
                        <Link to={`/students/${student.id}`} className="flex gap-3 px-4 py-2 text-sm hover:bg-muted/50">
                          <span className="w-6 text-right text-muted-foreground tabular-nums">{index + 1}</span>
                          <span className="min-w-0 flex-1 font-medium">{student.full_name}</span>
                          <span className="text-muted-foreground">{student.student_code}</span>
                        </Link>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="p-4 text-sm text-muted-foreground">{t("classes.noStudents")}</p>
                )}
              </ContentPanel>
            ) : null}
            {adding ? <AddSubjectsDialog item={found} onClose={() => setAdding(false)} /> : null}
          </>
        )}
      </AsyncContent>
      {classDialog}
    </PageContainer>
  );
}
