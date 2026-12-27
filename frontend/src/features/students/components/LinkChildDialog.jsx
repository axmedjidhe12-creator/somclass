import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AsyncContent } from "@/components/common/AsyncContent";
import { SearchInput } from "@/components/common/SearchInput";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useAddParentMutation, useGetStudentsQuery } from "@/features/students/api/studentsApiSlice";
import { useStudentOptions } from "@/features/students/components/useStudentOptions";
import { useApiAction } from "@/hooks/useApiAction";

function Results({ q, onPick }) {
  const { t } = useTranslation();
  const query = useGetStudentsQuery({ q, pageSize: 8 });

  return (
    <AsyncContent query={query}>
      {({ data }) =>
        data.length ? (
          <ul className="divide-y rounded-xl border bg-card">
            {data.map((student) => (
              <li key={student.id}>
                <button
                  type="button"
                  className="flex w-full justify-between gap-3 px-3 py-2 text-left hover:bg-muted"
                  onClick={() => onPick(student)}
                >
                  <span className="font-medium">{student.full_name}</span>
                  <span className="text-muted-foreground">{student.class?.name ?? student.student_code}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">{t("students.empty.list")}</p>
        )
      }
    </AsyncContent>
  );
}

/** Finds a student by name or number and links them to the parent. */
export function LinkChildDialog({ parent, onClose }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const { relationships } = useStudentOptions();
  const [addParent] = useAddParentMutation();
  const [q, setQ] = useState("");
  const [relationship, setRelationship] = useState(parent.children[0]?.relationship ?? "father");

  const pick = async (student) => {
    const result = await run(addParent({ id: student.id, parent_id: parent.id, relationship }), t("common.saved"));
    if (result) onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("parents.addChild")}</DialogTitle>
          <DialogDescription>{parent.full_name}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor="relationship">{t("parents.relationship")}</Label>
          <NativeSelect
            id="relationship"
            className="w-full"
            value={relationship}
            onChange={(event) => setRelationship(event.target.value)}
          >
            {relationships.map(({ value, label }) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <SearchInput aria-label={t("students.search")} placeholder={t("students.search")} onSearch={setQ} />
        {q.length > 1 ? <Results q={q} onPick={pick} /> : null}
      </DialogContent>
    </Dialog>
  );
}
