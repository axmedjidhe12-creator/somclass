import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";

/**
 * Asks before something important. Render it only while it is open. `onConfirm`
 * receives the typed reason when `needsReason`; the dialog closes itself unless
 * it resolves to null (the action failed).
 */
export function ConfirmDialog({ title, description, confirmLabel, destructive, needsReason, minReason = 5, onConfirm, onClose }) {
  const { t } = useTranslation();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const confirm = async (event) => {
    event.preventDefault();
    setBusy(true);
    const result = await onConfirm(reason.trim());
    if (result === null) setBusy(false);
    else onClose();
  };

  return (
    <AlertDialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <form onSubmit={confirm} className="contents">
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          {needsReason ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="confirm-reason">{t("form.reason")}</Label>
              <Textarea
                id="confirm-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={255}
                rows={3}
              />
              <p className="text-xs text-muted-foreground">{t("form.reasonHint", { count: minReason })}</p>
            </div>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t("common.cancel")}</AlertDialogCancel>
            <Button
              type="submit"
              variant={destructive ? "destructive" : "default"}
              disabled={busy || (needsReason && reason.trim().length < minReason)}
            >
              {busy ? <Spinner /> : confirmLabel}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
