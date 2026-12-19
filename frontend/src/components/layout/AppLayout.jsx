import { Suspense } from "react";
import { useSelector } from "react-redux";
import { Outlet, useLocation } from "react-router-dom";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { Spinner } from "@/components/ui/spinner";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useNavigation } from "@/config/navigation";
import { selectCurrentUser } from "@/features/auth/store/authSlice";
import { useAppName } from "@/hooks/useBranding";

function usePageTitle() {
  const { pathname } = useLocation();
  const navigation = useNavigation(Boolean(useSelector(selectCurrentUser)?.school));
  const appName = useAppName();
  const match = navigation
    .flatMap(({ items }) => items)
    .find(({ path }) => pathname === path || pathname.startsWith(`${path}/`));
  return match?.title ?? appName;
}

export default function AppLayout() {
  const title = usePageTitle();

  return (
    <SidebarProvider
      style={{
        "--sidebar-width": "calc(var(--spacing) * 72)",
        "--header-height": "calc(var(--spacing) * 12)",
      }}
    >
      <AppSidebar variant="inset" />
      <SidebarInset>
        <SiteHeader title={title} />
        <main className="flex flex-1 flex-col gap-4 bg-background p-4 text-foreground md:gap-6 md:p-6">
          <Suspense fallback={<Spinner className="m-auto" />}>
            <Outlet />
          </Suspense>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
