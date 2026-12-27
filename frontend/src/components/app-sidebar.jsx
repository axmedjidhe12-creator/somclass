import { useDispatch, useSelector } from "react-redux";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LogOutIcon } from "lucide-react";

import { AppLogo } from "@/components/common/AppLogo";
import { NavUser } from "@/components/nav-user";
import { findActiveItem, useNavigation } from "@/config/navigation";
import { useApiAction } from "@/hooks/useApiAction";
import { useAppName } from "@/hooks/useBranding";
import { roleLabel } from "@/i18n";
import {
  selectCurrentUser,
  lastLoginPath,
  logOut,
} from "@/features/auth/store/authSlice";
import { useLogoutMutation } from "@/features/auth/api/authApiSlice";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

export function AppSidebar({ ...props }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const user = useSelector(selectCurrentUser);
  const [logout] = useLogoutMutation();

  const handleLogout = async () => {
    await run(logout(), t("auth.signedOut"));
    dispatch(logOut());
    navigate(lastLoginPath(), { replace: true });
  };

  const fullName = [user?.first_name, user?.last_name]
    .filter(Boolean)
    .join(" ");

  const visibleNav = useNavigation(Boolean(user?.school));
  const activePath = findActiveItem(visibleNav, location.pathname)?.path;
  const appName = useAppName();

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        {/* To the public front page; its button leads back to the dashboard. */}
        <Link
          to="/"
          className="flex h-(--header-height) items-center gap-3 rounded-xl bg-card px-4 text-card-foreground shadow-sm ring-ring outline-none focus-visible:ring-2"
        >
          {user?.school?.logo_url ? (
            <img src={user.school.logo_url} alt="" className="size-8 shrink-0 rounded-sm bg-white object-contain" />
          ) : (
            <AppLogo />
          )}
          <span className="truncate text-base font-semibold">{appName}</span>
        </Link>
      </SidebarHeader>
      <div className="sidebar-panel m-2 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl text-sidebar-foreground shadow-md">
        <div className="p-3">
          <NavUser
            user={{
              name: fullName || user?.username,
              detail: [roleLabel(user?.role_key, user?.role), user?.school?.code].filter(Boolean).join(" · "),
              avatar: user?.img_url || "",
            }}
          />
        </div>
        <SidebarContent>
        {visibleNav.map((section) => (
          <SidebarGroup key={section.section} className="py-1 pr-0 pl-3">
            <SidebarGroupLabel>{section.section}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {section.items.map((item) => {
                  const Icon = item.icon;

                  return (
                    <SidebarMenuItem key={item.path}>
                      <SidebarMenuButton
                        isActive={item.path === activePath}
                        tooltip={item.title}
                        // The open page runs into the edge of the panel, like a tab.
                        className="h-9 gap-3 rounded-l-full rounded-r-none pl-4 [&_svg]:size-4.5 data-active:bg-sidebar-primary data-active:font-semibold data-active:text-sidebar-primary-foreground data-active:hover:bg-sidebar-primary data-active:hover:text-sidebar-primary-foreground"
                        render={<Link to={item.path} />}
                      >
                        {Icon ? <Icon /> : null}
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
        </SidebarContent>
        <SidebarFooter className="p-3">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" className="gap-3 rounded-full px-2" onClick={handleLogout}>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-primary text-sidebar-primary-foreground">
                  <LogOutIcon />
                </span>
                <span>{t("auth.logout")}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </div>
    </Sidebar>
  );
}
