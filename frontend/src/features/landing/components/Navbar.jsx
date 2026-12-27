import { useState } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { MenuIcon, XIcon } from "lucide-react";
import { AppLogo } from "@/components/common/AppLogo";
import { LanguageSwitch } from "@/components/language-switch";
import { ModeToggle } from "@/components/mode-toggle";
import { Button } from "@/components/ui/button";
import { selectCurrentUser } from "@/features/auth/store/authSlice";
import { useAppName } from "@/hooks/useBranding";

// Plain links, so the browser scrolls to the section
const NAV_LINKS = [
  { key: "home", href: "/#home" },
  { key: "features", href: "/#features" },
  { key: "faq", href: "/#faq" },
  { key: "guide", href: "/guide" },
  { key: "contact", href: "/contact" },
];

export default function Navbar() {
  const { t } = useTranslation();
  const user = useSelector(selectCurrentUser);
  const appName = useAppName();
  const [open, setOpen] = useState(false);

  const links = NAV_LINKS.map(({ key, href }) => (
    <a
      key={key}
      href={href}
      onClick={() => setOpen(false)}
      className="py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      {t(`landing.nav.${key}`)}
    </a>
  ));

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur print:hidden">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2 font-semibold text-foreground">
          <AppLogo className="size-9" />
          <span className="hidden sm:inline">{appName}</span>
        </Link>

        <nav className="hidden items-center gap-6 md:flex">{links}</nav>

        <div className="flex items-center gap-2">
          <LanguageSwitch />
          <ModeToggle />
          <Button nativeButton={false} render={<Link to={user ? "/dashboard" : "/auth/login"} />}>
            {t(user ? "nav.dashboard" : "auth.signIn")}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setOpen((previous) => !previous)}
            aria-label={t("common.toggleMenu")}
            aria-expanded={open}
          >
            {open ? <XIcon /> : <MenuIcon />}
          </Button>
        </div>
      </div>

      {open ? (
        <nav className="flex flex-col border-t bg-background px-4 py-3 sm:px-6 md:hidden">{links}</nav>
      ) : null}
    </header>
  );
}
