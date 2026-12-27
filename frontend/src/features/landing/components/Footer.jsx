import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { GraduationCap } from "lucide-react";
import { useAppName } from "@/hooks/useBranding";

const FOOTER_LINKS = [
  { label: "about", to: "/about" },
  { label: "contact", to: "/contact" },
  { label: "guide", to: "/guide" },
  { label: "privacy", to: "/privacy" },
  { label: "terms", to: "/terms" },
];

export default function Footer() {
  const { t } = useTranslation();
  const year = new Date().getFullYear();
  const appName = useAppName();

  return (
    <footer className="border-t bg-muted/30 print:hidden">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2 font-semibold text-foreground">
          <GraduationCap className="size-5 text-primary-ink" />
          <span>{appName}</span>
        </div>

        <nav className="flex flex-wrap gap-x-6 gap-y-2">
          {FOOTER_LINKS.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              {t(`landing.nav.${link.label}`)}
            </Link>
          ))}
        </nav>
      </div>

      <div className="border-t py-4">
        <p className="mx-auto max-w-6xl px-4 text-center text-xs text-muted-foreground sm:px-6">
          © {year} {appName}. {t("landing.rights")}
        </p>
      </div>
    </footer>
  );
}
