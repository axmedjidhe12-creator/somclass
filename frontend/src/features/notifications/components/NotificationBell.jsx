import { useNavigate } from "react-router-dom";
import { BellIcon, CheckCheckIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";
import {
  useGetNotificationsQuery,
  useGetUnreadNotificationCountQuery,
  useMarkNotificationsSeenMutation,
} from "@/features/notifications/api/notificationsApiSlice";

export function NotificationBell() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: notifications = [], isLoading } = useGetNotificationsQuery(
    undefined,
    { pollingInterval: 30000, refetchOnFocus: true }
  );
  const { data: unreadData } = useGetUnreadNotificationCountQuery(undefined, {
    pollingInterval: 30000,
    refetchOnFocus: true,
  });
  const [markSeen, { isLoading: marking }] = useMarkNotificationsSeenMutation();

  const unreadCount = unreadData?.count ?? 0;
  const items = Array.isArray(notifications) ? notifications : [];

  const handleOpenChange = async (open) => {
    if (open && unreadCount > 0) {
      try {
        await markSeen({ all: true }).unwrap();
      } catch {
        // Keep list visible even if mark-read fails.
      }
    }
  };

  const handleClick = async (notification) => {
    if (!notification.seen) {
      try {
        await markSeen({ id: notification.id }).unwrap();
      } catch {
        // Ignore mark failures and still navigate.
      }
    }
    if (notification.link) {
      navigate(notification.link);
    }
  };

  return (
    <DropdownMenu onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger
        render={<Button variant="outline" size="icon" className="relative" />}
      >
        <BellIcon className="size-4" />
        {unreadCount > 0 ? (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-medium text-destructive-foreground">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
        <span className="sr-only">{t("common.notifications")}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0 sm:w-96">
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <p className="text-sm font-semibold text-foreground">{t("common.notifications")}</p>
          {unreadCount > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-xs"
              disabled={marking}
              onClick={(e) => {
                e.preventDefault();
                markSeen({ all: true });
              }}
            >
              <CheckCheckIcon className="size-3.5" />
              {t("common.markAllRead")}
            </Button>
          ) : null}
        </div>
        <DropdownMenuSeparator className="my-0" />
        <ScrollArea className="h-80">
          {isLoading ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              {t("common.loading")}
            </p>
          ) : items.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              {t("common.noNotifications")}
            </p>
          ) : (
            <div className="py-1">
              {items.map((notification) => (
                <DropdownMenuItem
                  key={notification.id}
                  className={cn(
                    "flex cursor-pointer flex-col items-start gap-1 rounded-none px-3 py-2.5 whitespace-normal",
                    !notification.seen && "bg-muted/50"
                  )}
                  onClick={() => handleClick(notification)}
                >
                  <span className="text-sm leading-snug">
                    {notification.message}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(notification.createdAt)}
                    {notification.from
                      ? ` · ${notification.from.first_name || ""} ${notification.from.last_name || ""}`.trim()
                      : ""}
                  </span>
                </DropdownMenuItem>
              ))}
            </div>
          )}
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
