import { useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LockOpenIcon, MegaphoneIcon, SendIcon, Undo2Icon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import {
  useGetGradeSheetQuery,
  usePublishGradesMutation,
  useReturnGradesMutation,
  useSubmitGradesMutation,
  useUnlockGradesMutation,
} from "@/features/grading/api/gradingApiSlice";
import { SheetStatus } from "@/features/grading/components/gradeUi";
import { ScoreInputs } from "@/features/grading/components/ScoreInputs";
import { useScores } from "@/features/grading/hooks/useScores";
import { useApiAction } from "@/hooks/useApiAction";
import { usePermissions } from "@/hooks/usePermissions";
import { cn } from "@/lib/utils";

/** Whether what was typed is safe. Read out loud when it changes. */
function SaveState({ scores }) {
  const { t } = useTranslation();
  const state = (() => {
    if (scores.invalid) return "invalid";
    if (scores.failure) return scores.failure;
    if (scores.saving) return "saving";
    return scores.unsaved ? "unsaved" : "saved";
  })();
  const wrong = state === "invalid" || state === "offline" || state === "refused";
  return (
    <p role="status" className={cn("text-sm", wrong ? "font-medium text-destructive" : "text-muted-foreground")}>
      {t(`grades.save.${state}`)}
      {scores.failure && !scores.invalid ? (
        <Button variant="link" size="sm" className="px-1.5" onClick={scores.save}>
          {t("common.retry")}
        </Button>
      ) : null}
    </p>
  );
}

function Sheet({ sheet, args }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const { canAccess } = usePermissions();
  const scores = useScores(sheet, args);
  const [submitGrades] = useSubmitGradesMutation();
  const [returnGrades] = useReturnGradesMutation();
  const [unlockGrades] = useUnlockGradesMutation();
  const [publishGrades] = usePublishGradesMutation();
  // The open question, if any
  const [asking, setAsking] = useState(null);

  const about = { class_subject_id: sheet.class_subject_id, term_id: sheet.term.id };
  const { status, refused } = sheet;
  const missing = sheet.students
    .filter(({ left }) => !left)
    .reduce((sum, student) => sum + sheet.components.filter(({ id }) => student.scores[id] === undefined).length, 0);

  const questions = {
    submit: {
      title: t("grades.submitTitle", { subject: sheet.subject, class: sheet.class.name }),
      description: [missing ? t("grades.missingScores", { count: missing }) : null, t("grades.submitHint")].filter(Boolean).join(" "),
      confirmLabel: t("grades.submit"),
      onConfirm: () => run(submitGrades(about), t("grades.submittedToast")),
    },
    return: {
      title: t("grades.returnTitle", { subject: sheet.subject, class: sheet.class.name }),
      description: t("grades.returnHint"),
      confirmLabel: t("grades.return"),
      needsReason: true,
      onConfirm: (reason) => run(returnGrades({ ...about, reason }), t("common.saved")),
    },
    publish: {
      title: t("grades.publishTitle", { subject: sheet.subject, class: sheet.class.name }),
      description: t("grades.publishHint"),
      confirmLabel: t("grades.publish"),
      onConfirm: () =>
        run(publishGrades({ termId: sheet.term.id, class_subject_id: sheet.class_subject_id }), t("grades.publishedToast")),
    },
    unlock: {
      title: t("grades.unlockTitle", { subject: sheet.subject, class: sheet.class.name }),
      description: t("grades.unlockHint"),
      confirmLabel: t("grades.unlock"),
      needsReason: true,
      onConfirm: (reason) => run(unlockGrades({ ...about, reason }), t("common.saved")),
    },
  };
  // The question counts what is missing, so first everything typed is saved.
  const ask = async (name) => {
    if (await scores.save()) setAsking(name);
  };
  const button = (name, Icon, variant) => (
    <Button variant={variant} disabled={scores.saving || scores.invalid > 0} onClick={() => ask(name)}>
      <Icon />
      {t(`grades.${name}`)}
    </Button>
  );
  const canPublish = canAccess(["grades.publish"]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <SheetStatus status={status} />
        <span className="text-muted-foreground">
          {[sheet.term.name, sheet.teacher ?? t("classes.noTeacher")].join(" · ")}
        </span>
      </div>
      {refused ? (
        <p className="text-sm text-muted-foreground">
          {t(refused === "FORBIDDEN" ? "grades.viewOnly" : `errors.${refused}`)}
        </p>
      ) : null}
      {!refused && status === "submitted" ? (
        <p className="rounded-lg border bg-muted/50 px-4 py-3 text-sm">{t("grades.changesAreLogged")}</p>
      ) : null}
      {sheet.students.length ? (
        <ScoreInputs sheet={sheet} scores={scores} />
      ) : (
        <p className="rounded-xl border bg-card p-8 text-center text-muted-foreground">{t("classes.noStudents")}</p>
      )}
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t bg-background px-4 py-3 md:mx-0">
        {refused ? <span /> : <SaveState scores={scores} />}
        <div className="flex flex-wrap gap-2">
          {status === "draft" && !refused && canAccess(["grades.submit"]) ? button("submit", SendIcon) : null}
          {status === "submitted" && canPublish ? (
            <>
              {button("return", Undo2Icon, "outline")}
              {button("publish", MegaphoneIcon)}
            </>
          ) : null}
          {status === "published" && canAccess(["grades.unlock"]) ? button("unlock", LockOpenIcon, "outline") : null}
        </div>
      </div>
      {asking ? <ConfirmDialog {...questions[asking]} onClose={() => setAsking(null)} /> : null}
    </>
  );
}

export default function GradeSheetPage() {
  const { t } = useTranslation();
  const { classSubjectId } = useParams();
  const [params] = useSearchParams();
  const { canAccess } = usePermissions();
  const termId = params.get("term") ?? "";
  const args = { classSubjectId, termId };
  const query = useGetGradeSheetQuery(args);
  const sheet = query.currentData;
  // A class teacher came from the class to look at a subject of a colleague.
  const toList = canAccess(["grades.enter", "grades.publish"]);

  return (
    <PageContainer variant="full">
      <PageHeader
        title={sheet ? `${sheet.subject} · ${sheet.class.name}` : t("nav.grades")}
        backTo={toList ? `/grades${termId ? `?term=${termId}` : ""}` : "/academics/classes"}
      />
      <AsyncContent query={{ ...query, data: sheet }}>
        {(found) => <Sheet key={`${found.class_subject_id}-${found.term.id}`} sheet={found} args={args} />}
      </AsyncContent>
    </PageContainer>
  );
}
