import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckIcon, CopyIcon, MessageCircleIcon } from "lucide-react";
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
 * no code for the platform team. With `whatsapp`, a phone number, the message
 * can be opened there; the user still presses send.
 */
export function TemporaryPasswordDialog({ account, onClose }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const { code, username, temporaryPassword: password } = account;
  const url = `${window.location.origin}${code ? "/auth/login" : "/platform/login"}`;

  const text = t(code ? "temporary.message" : "temporary.messagePlatform", { url, code, username, password });

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
  };

  return (
    // Only the button closes it: a stray click would lose the password.
    <Dialog open onOpenChange={(open, { reason }) => !open && reason === "close-press" && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("temporary.title")}</DialogTitle>
          <DialogDescription>{t("temporary.hint")}</DialogDescription>
        </DialogHeader>
        <div className="rounded-lg border px-4 py-2 select-text">
          {code ? <DetailRow label={t("auth.schoolCode")} value={code} /> : null}
          <DetailRow label={t(account.phone ? "form.phone" : "form.username")} value={username} />
          <DetailRow
            label={t("temporary.password")}
            value={<code className="text-base font-semibold whitespace-nowrap">{password}</code>}
          />
        </div>
        <DialogFooter className="flex-wrap">
          <Button variant="outline" onClick={onClose}>
            {t("common.close")}
          </Button>
          {account.whatsapp ? (
            <Button
              variant="outline"
              nativeButton={false}
              render={
                <a
                  href={`https://wa.me/${account.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`}
                  target="_blank"
                  rel="noreferrer"
                />
              }
            >
              <MessageCircleIcon />
              {t("temporary.whatsapp")}
            </Button>
          ) : null}
          <Button onClick={copy}>
            {copied ? <CheckIcon /> : <CopyIcon />}
            {copied ? t("common.copied") : t("temporary.copyAll")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
