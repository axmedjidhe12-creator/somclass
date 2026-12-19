import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";

const MAX_ROWS = 12;
let lastKey = 0;
const toRow = ({ text, mark }) => ({ key: (lastKey += 1), text, mark: String(mark) });

/**
 * A list of names with a mark each: the exams of a template, or the names of
 * totals. rows: [{ text, mark }]. `summary(rows)` is shown below the list as
 * { text, wrong }; nothing can be saved while it is wrong. `name`: label and
 * value of a name for the whole list. `onSave` gets { name, rows }.
 */
export function MarksDialog({ title, description, name, rows, textLabel, markLabel, locked, summary, onSave, onClose }) {
  const { t } = useTranslation();
  const [title_, setTitle] = useState(name?.value ?? "");
  const [list, setList] = useState(() => rows.map(toRow));
  const [busy, setBusy] = useState(false);

  const change = (key, values) => setList((current) => current.map((row) => (row.key === key ? { ...row, ...values } : row)));
  const parsed = list.map(({ text, mark }) => ({ text: text.trim(), mark: mark.trim() === "" ? NaN : Number(mark.replace(",", ".")) }));
  const state = summary(parsed);
  const incomplete = parsed.some(({ text, mark }) => !text || Number.isNaN(mark)) || (name && !title_.trim());

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    const result = await onSave({ name: title_.trim(), rows: parsed });
    if (result === null) setBusy(false);
    else onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} className="contents">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          {name ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="marks-name">{name.label}</Label>
              <Input id="marks-name" value={title_} maxLength={60} onChange={(event) => setTitle(event.target.value)} />
            </div>
          ) : null}
          <div className="flex flex-col gap-2">
            <div className="flex gap-2 text-sm font-medium">
              <span className="flex-1">{textLabel}</span>
              <span className="w-24">{markLabel}</span>
              {locked ? null : <span className="w-8" />}
            </div>
            {list.map(({ key, text, mark }, index) => (
              <div key={key} className="flex items-center gap-2">
                <Input
                  aria-label={`${textLabel} ${index + 1}`}
                  className="min-w-0 flex-1"
                  value={text}
                  maxLength={40}
                  disabled={locked}
                  onChange={(event) => change(key, { text: event.target.value })}
                />
                <Input
                  aria-label={`${markLabel} ${index + 1}`}
                  className="w-24 tabular-nums"
                  inputMode="decimal"
                  value={mark}
                  maxLength={5}
                  disabled={locked}
                  onChange={(event) => change(key, { mark: event.target.value })}
                />
                {locked ? null : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={list.length === 1}
                    onClick={() => setList((current) => current.filter((row) => row.key !== key))}
                  >
                    <Trash2Icon />
                    <span className="sr-only">{`${t("common.remove")} ${text}`}</span>
                  </Button>
                )}
              </div>
            ))}
            <div className="flex items-center justify-between gap-3">
              {locked ? (
                <span />
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={list.length >= MAX_ROWS}
                  onClick={() => setList((current) => [...current, toRow({ text: "", mark: "" })])}
                >
                  <PlusIcon />
                  {t("grading.addRow")}
                </Button>
              )}
              <p role="status" className={state.wrong ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"}>
                {state.text}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={busy || incomplete || state.wrong}>
              {busy ? <Spinner /> : t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
