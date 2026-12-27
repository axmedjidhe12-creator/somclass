import { Suspense } from "react";
import { useSelector } from "react-redux";
import { Outlet, useLocation } from "react-router-dom";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { Spinner } from "@/components/ui/spinner";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { findActiveItem, useNavigation } from "@/config/navigation";
import { selectCurrentUser } from "@/features/auth/store/authSlice";
import { EnteredSchoolBar } from "@/features/schools/components/EnteredSchoolBar";
import { useAppName } from "@/hooks/useBranding";

function usePageTitle() {
  const { pathname } = useLocation();
  const navigation = useNavigation(Boolean(useSelector(selectCurrentUser)?.school));
  const appName = useAppName();
  return findActiveItem(navigation, pathname)?.title ?? appName;
}

export default function AppLayout() {
  const title = usePageTitle();

  return (
    <SidebarProvider
      style={{
        "--sidebar-width": "calc(var(--spacing) * 72)",
        "--header-height": "calc(var(--spacing) * 14)",
      }}
    >
      <AppSidebar variant="inset" />
      <SidebarInset className="min-w-0 md:peer-data-[variant=inset]:shadow-none">
        <SiteHeader title={title} />
        <EnteredSchoolBar />
        <main className="flex flex-1 flex-col gap-4 bg-background p-4 text-foreground md:gap-6 md:p-6">
          <Suspense fallback={<Spinner className="m-auto" />}>
            <Outlet />
          </Suspense>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
