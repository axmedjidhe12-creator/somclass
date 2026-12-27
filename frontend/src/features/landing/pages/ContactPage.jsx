import { useTranslation } from "react-i18next";
import { MapPinIcon, MessageCircleIcon, PhoneIcon } from "lucide-react";
import {
  SUPPORT_PHONE,
  SUPPORT_PHONE_LABEL,
  supportWhatsAppUrl,
} from "@/config/contact";
import { useAppName } from "@/hooks/useBranding";
import ContentPage from "../components/ContentPage";

// label: key in i18n, landing
const CONTACTS = [
  {
    icon: MessageCircleIcon,
    label: "whatsapp",
    value: SUPPORT_PHONE_LABEL,
    href: supportWhatsAppUrl(),
  },
  {
    icon: PhoneIcon,
    label: "phone",
    value: SUPPORT_PHONE_LABEL,
    href: `tel:${SUPPORT_PHONE}`,
  },
  { icon: MapPinIcon, label: "location" },
];

export default function ContactPage() {
  const { t } = useTranslation();
  const appName = useAppName();

  return (
    <ContentPage
      title={t("landing.contactTitle")}
      subtitle={t("landing.contactSubtitle", { appName })}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        {CONTACTS.map((contact) => (
          <div key={contact.label} className="rounded-xl border p-4">
            <div className="mb-3 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary-ink">
              <contact.icon className="size-5" />
            </div>
            <h2 className="text-base">{t(`landing.${contact.label}`)}</h2>
            {contact.href ? (
              <a
                href={contact.href}
                className="mt-1 block text-sm text-primary-ink hover:underline"
              >
                {contact.value}
              </a>
            ) : (
              <p className="mt-1 text-sm">{t("landing.city")}</p>
            )}
          </div>
        ))}
      </div>
    </ContentPage>
  );
}
