import { useNavigate } from "react-router-dom"
import { useTranslation } from "react-i18next"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useSidebar } from "@/components/ui/sidebar"
import { supportWhatsAppUrl } from "@/config/contact"
import { initials as getInitials } from "@/lib/format"
import { BookOpenIcon, CircleUserRoundIcon, EllipsisVerticalIcon, MessageCircleIcon } from "lucide-react"

/** Who is signed in, on top of the menu, with their own pages behind it. */
export function NavUser({ user }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { isMobile } = useSidebar()
  const initials = getInitials(user?.name)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            data-sidebar="user"
            className="flex w-full items-center gap-3 rounded-xl bg-card p-2 text-card-foreground shadow-sm ring-ring outline-none hover:bg-accent focus-visible:ring-2 aria-expanded:bg-accent"
          />
        }>
        <Avatar className="size-9">
          <AvatarImage src={user?.avatar} alt={user?.name} />
          <AvatarFallback className="bg-primary text-primary-foreground">{initials}</AvatarFallback>
        </Avatar>
        <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
          <span className="truncate font-semibold">{user?.name}</span>
          <span className="truncate text-xs text-muted-foreground">
            {user?.detail}
          </span>
        </div>
        <EllipsisVerticalIcon className="ml-auto size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="min-w-56"
        side={isMobile ? "bottom" : "right"}
        align="start"
        sideOffset={4}>
        <DropdownMenuGroup>
          <DropdownMenuLabel className="p-0 font-normal">
            <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
              <Avatar className="size-8">
                <AvatarImage src={user?.avatar} alt={user?.name} />
                <AvatarFallback className="rounded-lg">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{user?.name}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {user?.detail}
                </span>
              </div>
            </div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => navigate("/profile")}>
            <CircleUserRoundIcon />
            {t("nav.profile")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate("/guide")}>
            <BookOpenIcon />
            {t("guide.menu")}
          </DropdownMenuItem>
          <DropdownMenuItem
            render={<a href={supportWhatsAppUrl()} target="_blank" rel="noreferrer" />}>
            <MessageCircleIcon />
            {t("guide.ask")}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
