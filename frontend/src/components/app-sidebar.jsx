import { useDispatch, useSelector } from "react-redux";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { GraduationCapIcon } from "lucide-react";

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
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="data-[slot=sidebar-menu-button]:p-1.5!"
              render={<Link to="/dashboard" />}
            >
              {user?.school?.logo_url ? (
                <img src={user.school.logo_url} alt="" className="size-6 shrink-0 rounded-sm bg-white object-contain" />
              ) : (
                <GraduationCapIcon className="size-5!" />
              )}
              <span className="text-base font-semibold">{appName}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {visibleNav.map((section) => (
          <SidebarGroup key={section.section}>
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
      <SidebarFooter>
        <NavUser
          user={{
            name: fullName || user?.username,
            detail: [roleLabel(user?.role_key, user?.role), user?.school?.code].filter(Boolean).join(" · "),
            avatar: user?.img_url || "",
          }}
          onLogout={handleLogout}
        />
      </SidebarFooter>
    </Sidebar>
  );
}
