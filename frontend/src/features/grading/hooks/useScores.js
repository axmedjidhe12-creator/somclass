import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { gradingApiSlice, useSaveScoresMutation } from "@/features/grading/api/gradingApiSlice";
import { readScore } from "@/features/grading/utils/scores";
import { useUnsavedWarning } from "@/hooks/useUnsavedWarning";
import { errorMessage } from "@/i18n";

const SAVE_AFTER = 1_500;
const RETRY_AFTER = 10_000;
const keyOf = (studentId, componentId) => `${studentId}:${componentId}`;

/**
 * The scores of an open sheet. What is typed stays here until the API has it,
 * and is sent a moment after the last key. Without internet it keeps trying.
 * `args` are those the sheet was loaded with.
 */
export function useScores(sheet, args) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [saveScores, { isLoading: saving }] = useSaveScoresMutation();
  // Typed text by student and component
  const [edits, setEdits] = useState({});
  // "offline": trying again by itself. "refused": waits for the user.
  const [failure, setFailure] = useState(null);

  const { pending, invalid } = useMemo(() => {
    const scores = [];
    let wrong = 0;
    for (const student of sheet.students) {
      for (const { id, max_mark: max } of sheet.components) {
        const text = edits[keyOf(student.id, id)];
        if (text === undefined) continue;
        const score = readScore(text, max);
        if (score === undefined) wrong += 1;
        else if (score !== (student.scores[id] ?? null)) scores.push({ student_id: student.id, component_id: id, score });
      }
    }
    return { pending: scores, invalid: wrong };
  }, [edits, sheet]);

  const about = { class_subject_id: sheet.class_subject_id, term_id: sheet.term.id };
  const save = useCallback(
    async () => {
      if (!pending.length) return true;
      try {
        const { status } = await saveScores({ ...about, scores: pending }).unwrap();
        dispatch(
          gradingApiSlice.util.updateQueryData("getGradeSheet", args, (draft) => {
            draft.status = status;
            for (const row of pending) {
              const { scores } = draft.students.find(({ id }) => id === row.student_id);
              if (row.score === null) delete scores[row.component_id];
              else scores[row.component_id] = row.score;
            }
          })
        );
        // Not what was typed while this was on its way
        setEdits((current) => {
          const rest = { ...current };
          for (const row of pending) {
            const key = keyOf(row.student_id, row.component_id);
            if (rest[key] === edits[key]) delete rest[key];
          }
          return rest;
        });
        setFailure(null);
        return true;
      } catch (error) {
        const refused = typeof error?.status === "number" && error.status < 500;
        setFailure(refused ? "refused" : "offline");
        if (refused) toast.error(t("common.actionFailed"), { description: errorMessage(error) });
        return false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- args and about never change while a sheet is open
    [pending, edits, saveScores, dispatch, t]
  );

  useEffect(() => {
    if (!pending.length || saving || failure === "refused") return undefined;
    const timer = setTimeout(save, failure ? RETRY_AFTER : SAVE_AFTER);
    return () => clearTimeout(timer);
  }, [pending, saving, failure, save]);

  // Going to another page within that moment: send the rest
  const unsent = useRef(null);
  useEffect(() => {
    unsent.current = pending.length && !sheet.refused ? { ...about, scores: pending } : null;
  });
  useEffect(
    () => () => {
      if (!unsent.current) return;
      const request = dispatch(gradingApiSlice.endpoints.saveScores.initiate(unsent.current, { track: false }));
      request.finally(() => dispatch(gradingApiSlice.util.invalidateTags(["Grades"])));
    },
    [dispatch]
  );

  useUnsavedWarning(pending.length > 0 || invalid > 0);

  return {
    textOf: (student, componentId) =>
      edits[keyOf(student.id, componentId)] ?? String(student.scores[componentId] ?? ""),
    type: (studentId, componentId, text) => {
      setEdits((current) => ({ ...current, [keyOf(studentId, componentId)]: text }));
      setFailure(null);
    },
    save,
    saving,
    failure,
    invalid,
    unsaved: pending.length > 0,
  };
}
