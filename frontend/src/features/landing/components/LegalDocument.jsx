import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { SUPPORT_PHONE, SUPPORT_PHONE_LABEL, supportWhatsAppUrl } from "@/config/contact";
import { useAppName } from "@/hooks/useBranding";
import en from "../content/en";
import so from "../content/so";
import ContentPage from "./ContentPage";

const DOCUMENTS = { en, so };

/** The privacy policy or the terms, in the reader's language. */
export default function LegalDocument({ name }) {
  const { t, i18n } = useTranslation();
  const appName = useAppName();
  const { title, subtitle, updated, sections } = (DOCUMENTS[i18n.language] ?? en)[name];
  const fill = (text) => text.replaceAll("{appName}", appName);
  const linkClass = "whitespace-nowrap font-medium text-primary-ink underline underline-offset-4";

  return (
    <ContentPage title={title} subtitle={fill(subtitle)}>
      <p className="text-sm">{updated}</p>

      {sections.map((section) => (
        <div key={section.heading} className="flex flex-col gap-2">
          <h2>{section.heading}</h2>
          {section.paragraphs?.map((text) => <p key={text}>{fill(text)}</p>)}
          {section.items ? (
            <ul className="flex list-disc flex-col gap-1.5 pl-5 leading-relaxed">
              {section.items.map((text) => <li key={text}>{fill(text)}</li>)}
            </ul>
          ) : null}
          {section.link ? (
            <Link to={section.link.to} className={linkClass}>{section.link.label}</Link>
          ) : null}
          {section.contact ? (
            <p>
              {t("landing.whatsapp")}: <a href={supportWhatsAppUrl()} className={linkClass}>{SUPPORT_PHONE_LABEL}</a>
              {" · "}
              {t("landing.phone")}: <a href={`tel:${SUPPORT_PHONE}`} className={linkClass}>{SUPPORT_PHONE_LABEL}</a>
            </p>
          ) : null}
        </div>
      ))}
    </ContentPage>
  );
}
