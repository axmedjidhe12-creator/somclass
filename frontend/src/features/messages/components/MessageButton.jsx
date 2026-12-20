import { useState } from "react";
import { MessageCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { MessageDialog } from "@/features/messages/components/MessageDialog";
import { usePermissions } from "@/hooks/usePermissions";

/**
 * Writes to somebody by WhatsApp, for whoever may. `message`: { title, template,
 * student_id, parent_id or user_id, ... }. Without children only the icon shows.
 */
export function MessageButton({ message, children, ...props }) {
  const { t } = useTranslation();
  const { canAccess } = usePermissions();
  const [open, setOpen] = useState(false);
  if (!canAccess(["messages.send"])) return null;

  return (
    <>
      <Button
        variant={children ? "outline" : "ghost"}
        size={children ? undefined : "icon"}
        aria-label={children ? undefined : t("messages.writeTo", { name: message.title })}
        {...props}
        onClick={() => setOpen(true)}
      >
        <MessageCircleIcon />
        {children}
      </Button>
      {open ? <MessageDialog messages={[message]} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** A phone number: tapping it calls, the button beside it opens WhatsApp. */
export function Phone({ phone, message }) {
  if (!phone) return "—";
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <a href={`tel:${phone}`} className="hover:underline">
        {phone}
      </a>
      <MessageButton message={message} />
    </span>
  );
}
