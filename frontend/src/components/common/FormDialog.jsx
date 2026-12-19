import { useState } from "react";
import { SchemaForm, buildInitialFormData } from "@/components/common/SchemaForm";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * A short form in a dialog. Render it only while it is open. `onSubmit` gets
 * { field: value }; the dialog closes itself unless it resolves to null.
 */
export function FormDialog({ title, description, schema, initial, submitLabel, onSubmit, onClose }) {
  const [formData, setFormData] = useState(() => buildInitialFormData(schema, initial));
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    const values = Object.fromEntries(Object.entries(formData).map(([name, { value }]) => [name, value]));
    const result = await onSubmit(values);
    if (result === null) setBusy(false);
    else onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <SchemaForm
          plain
          schema={schema}
          formData={formData}
          setFormData={setFormData}
          onSubmit={submit}
          submitLabel={submitLabel}
          loading={busy}
        />
      </DialogContent>
    </Dialog>
  );
}
