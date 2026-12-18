import { MapPinIcon, MessageCircleIcon, PhoneIcon } from "lucide-react";
import {
  SUPPORT_PHONE,
  SUPPORT_PHONE_LABEL,
  supportWhatsAppUrl,
} from "@/config/contact";
import { useAppName } from "@/hooks/useBranding";
import ContentPage from "../components/ContentPage";

const CONTACTS = [
  {
    icon: MessageCircleIcon,
    label: "WhatsApp",
    value: SUPPORT_PHONE_LABEL,
    href: supportWhatsAppUrl(),
  },
  {
    icon: PhoneIcon,
    label: "Phone",
    value: SUPPORT_PHONE_LABEL,
    href: `tel:${SUPPORT_PHONE}`,
  },
  { icon: MapPinIcon, label: "Location", value: "Jigjiga, Ethiopia" },
];

export default function ContactPage() {
  const appName = useAppName();

  return (
    <ContentPage
      title="Contact Us"
      subtitle={`Have a question? The ${appName} team is here to help.`}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        {CONTACTS.map((contact) => (
          <div key={contact.label} className="rounded-xl border p-4">
            <div className="mb-3 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <contact.icon className="size-5" />
            </div>
            <h2 className="text-base">{contact.label}</h2>
            {contact.href ? (
              <a
                href={contact.href}
                className="mt-1 block text-sm text-primary hover:underline"
              >
                {contact.value}
              </a>
            ) : (
              <p className="mt-1 text-sm">{contact.value}</p>
            )}
          </div>
        ))}
      </div>
    </ContentPage>
  );
}
