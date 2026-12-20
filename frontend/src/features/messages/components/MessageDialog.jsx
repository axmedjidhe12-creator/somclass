import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MessageCircleIcon } from "lucide-react";
import { AsyncContent } from "@/components/common/AsyncContent";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useLogMessageMutation, usePrepareMessageQuery } from "@/features/messages/api/messagesApiSlice";
import { LANGUAGES } from "@/i18n";
import { whatsappLink } from "@/lib/format";

/** The text of one message, which the user may still change. */
function Message({ prepared, language, onLanguage, onOpen, children }) {
  const { t } = useTranslation();
  const [text, setText] = useState(prepared.text);

  return (
    <>
      <DialogDescription>{t("messages.toPhone", { name: prepared.name, phone: prepared.phone })}</DialogDescription>
      <ToggleGroup
        aria-label={t("common.language")}
        variant="outline"
        spacing={0}
        value={[language]}
        onValueChange={([value]) => value && onLanguage(value)}
      >
        {LANGUAGES.map(({ code, label }) => (
          <ToggleGroupItem key={code} value={code}>
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Textarea
        aria-label={t("messages.text")}
        rows={8}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <p className="text-xs text-muted-foreground">{t("messages.youSend")}</p>
      <DialogFooter className="flex-wrap">
        {children}
        <Button
          nativeButton={false}
          render={<a href={whatsappLink(prepared.phone, text)} target="_blank" rel="noreferrer" onClick={onOpen} />}
        >
          <MessageCircleIcon />
          {t("messages.open")}
        </Button>
      </DialogFooter>
    </>
  );
}

/**
 * Prepares messages one after the other; WhatsApp opens and the user presses
 * send. `messages`: what the API's /messages/prepare takes, plus `title`.
 */
export function MessageDialog({ messages, onClose }) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  // Chosen here, it stays for the next ones. Until then: the school's language
  const [language, setLanguage] = useState();
  const [log] = useLogMessageMutation();
  const { title, ...message } = messages[step];
  const last = step === messages.length - 1;
  const query = usePrepareMessageQuery({ ...message, language });
  const next = (
    <Button variant="ghost" onClick={last ? onClose : () => setStep(step + 1)}>
      {t(last ? "common.close" : "messages.next")}
    </Button>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {messages.length > 1 ? `${step + 1} / ${messages.length}: ` : null}
            {title}
          </DialogTitle>
        </DialogHeader>
        <AsyncContent query={{ ...query, data: query.currentData }}>
          {(prepared) => (
            <Message
              key={`${step}-${prepared.language}`}
              prepared={prepared}
              language={prepared.language}
              onLanguage={setLanguage}
              // Not waited for: opening WhatsApp comes first
              onOpen={() => log(message)}
            >
              {next}
            </Message>
          )}
        </AsyncContent>
        {query.isError && !last ? <DialogFooter>{next}</DialogFooter> : null}
      </DialogContent>
    </Dialog>
  );
}
