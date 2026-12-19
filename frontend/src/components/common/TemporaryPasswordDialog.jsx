import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckIcon, CopyIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DetailRow } from "./DetailRow";

/**
 * Shows a new sign-in once. `account`: { code, username, temporaryPassword };
 * no code for the platform team.
 */
export function TemporaryPasswordDialog({ account, onClose }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const { code, username, temporaryPassword: password } = account;
  const url = `${window.location.origin}${code ? "/auth/login" : "/platform/login"}`;

  const copy = async () => {
    const text = t(code ? "temporary.message" : "temporary.messagePlatform", { url, code, username, password });
    await navigator.clipboard.writeText(text);
    setCopied(true);
  };

  return (
    // Only the button closes it: a stray click would lose the password.
    <Dialog open onOpenChange={(open, { reason }) => !open && reason === "close-press" && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("temporary.title")}</DialogTitle>
          <DialogDescription>{t("temporary.hint")}</DialogDescription>
        </DialogHeader>
        <div className="rounded-lg border px-4 py-2 select-text">
          {code ? <DetailRow label={t("auth.schoolCode")} value={code} /> : null}
          <DetailRow label={t("form.username")} value={username} />
          <DetailRow
            label={t("temporary.password")}
            value={<code className="text-base font-semibold whitespace-nowrap">{password}</code>}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("common.close")}
          </Button>
          <Button onClick={copy}>
            {copied ? <CheckIcon /> : <CopyIcon />}
            {copied ? t("common.copied") : t("temporary.copyAll")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
