import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";
import BrandingProvider from "@/features/settings/components/BrandingProvider";
import BrandingBootstrap from "@/features/settings/components/BrandingBootstrap";
import { store } from "./store";
import AppRouter from "./AppRouter";
import ErrorBoundary from "@/features/common/components/ErrorBoundary";
import SessionRestore from "@/features/auth/components/SessionRestore";

export default function AppProviders() {
  return (
    <Provider store={store}>
      <ThemeProvider>
        <BrandingProvider>
          <BrowserRouter>
            <ErrorBoundary>
              <TooltipProvider>
                <BrandingBootstrap />
                <SessionRestore>
                  <AppRouter />
                </SessionRestore>
                <Toaster richColors closeButton position="bottom-right" />
              </TooltipProvider>
            </ErrorBoundary>
          </BrowserRouter>
        </BrandingProvider>
      </ThemeProvider>
    </Provider>
  );
}
