import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Total } from "@/features/grading/components/gradeUi";
import { addUp, readScore } from "@/features/grading/utils/scores";
import { useIsMobile } from "@/hooks/use-mobile";

/** Enter and the arrows go to the same exam of the next or previous student. */
function moveBetweenStudents(event, perStudent) {
  const step = { Enter: perStudent, ArrowDown: perStudent, ArrowUp: -perStudent }[event.key];
  if (!step) return;
  event.preventDefault();
  const inputs = [...event.currentTarget.closest("[data-scores]").querySelectorAll("input")];
  const target = inputs[inputs.indexOf(event.currentTarget) + step];
  target?.focus();
  target?.select();
}

/** The scores of every student: a table, or a card for each student on a phone. */
export function ScoreInputs({ sheet, scores }) {
  const { t } = useTranslation();
  const isPhone = useIsMobile();
  const { components, students, refused } = sheet;

  const input = (student, { id, name, max_mark: max }) => {
    const text = scores.textOf(student, id);
    if (refused) return <span className="tabular-nums">{text || "—"}</span>;
    return (
      <Input
        id={`score-${student.id}-${id}`}
        aria-label={`${student.full_name}, ${name}`}
        aria-invalid={readScore(text, max) === undefined}
        inputMode="decimal"
        enterKeyHint="next"
        autoComplete="off"
        maxLength={5}
        className="h-10 w-full text-center text-base tabular-nums md:h-8 md:w-20 md:text-sm"
        value={text}
        onChange={(event) => scores.type(student.id, id, event.target.value)}
        onFocus={(event) => event.target.select()}
        onKeyDown={(event) => moveBetweenStudents(event, components.length)}
      />
    );
  };
  const total = (student) => (
    <Total
      {...addUp(components.map(({ id, max_mark: max }) => readScore(scores.textOf(student, id), max)))}
      scale={sheet}
    />
  );
  const nameOf = (student) => (
    <>
      {student.full_name} {student.left ? <Badge variant="outline">{t("grades.left")}</Badge> : null}
    </>
  );

  if (isPhone) {
    return (
      <ol data-scores className="flex flex-col gap-3">
        {students.map((student, index) => (
          <li key={student.id} className="flex flex-col gap-3 rounded-lg border p-3">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <p className="min-w-0 font-medium">
                <span className="text-muted-foreground tabular-nums">{index + 1}.</span> {nameOf(student)}
              </p>
              <span className="shrink-0">{total(student)}</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {components.map((part) => (
                <div key={part.id} className="flex flex-col justify-end gap-1">
                  <Label htmlFor={`score-${student.id}-${part.id}`} className="text-xs font-normal text-muted-foreground">
                    {part.name} / {part.max_mark}
                  </Label>
                  {input(student, part)}
                </div>
              ))}
            </div>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <div data-scores className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader className="bg-muted/50">
          <TableRow>
            <TableHead className="w-10 text-right">#</TableHead>
            <TableHead>{t("form.name")}</TableHead>
            {components.map(({ id, name, max_mark: max }) => (
              <TableHead key={id} className="text-center">
                {name} <span className="font-normal text-muted-foreground">/ {max}</span>
              </TableHead>
            ))}
            <TableHead>{t("grades.total")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {students.map((student, index) => (
            <TableRow key={student.id}>
              <TableCell className="text-right text-muted-foreground tabular-nums">{index + 1}</TableCell>
              <TableCell className="font-medium">{nameOf(student)}</TableCell>
              {components.map((part) => (
                <TableCell key={part.id} className="text-center">
                  <span className="inline-flex justify-center">{input(student, part)}</span>
                </TableCell>
              ))}
              <TableCell className="min-w-32">{total(student)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
