import { LanguageSwitch } from "@/components/language-switch";
import { ModeToggle } from "@/components/mode-toggle";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

export function SiteHeader({ title }) {
  return (
    <header
      className="mx-4 mt-2 flex h-(--header-height) shrink-0 items-center gap-2 rounded-xl bg-card text-card-foreground shadow-sm md:mx-6">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mx-2 h-4 data-vertical:self-auto" />
        <p className="truncate text-base font-semibold">{title}</p>
        <div className="ml-auto flex items-center gap-2">
          <NotificationBell />
          <LanguageSwitch />
          <ModeToggle />
        </div>
      </div>
    </header>
  );
}
