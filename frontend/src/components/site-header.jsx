import { LanguageSwitch } from "@/components/language-switch";
import { ModeToggle } from "@/components/mode-toggle";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

export function SiteHeader({ title }) {
  return (
    <header
      className="flex h-(--header-height) shrink-0 items-center gap-2 border-b border-border bg-background text-foreground transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mx-2 h-4 data-vertical:self-auto" />
        <p className="truncate text-base font-medium">{title}</p>
        <div className="ml-auto flex items-center gap-2">
          <NotificationBell />
          <LanguageSwitch />
          <ModeToggle />
        </div>
      </div>
    </header>
  );
}
