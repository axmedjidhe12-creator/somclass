import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { HomeIcon, ArrowLeftIcon } from "lucide-react";

export default function ErrorPage({ code = "404", title, message }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-background p-6">
      <div className="relative flex flex-col items-center text-center max-w-lg">
        {/* Large background number for visual depth */}
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 select-none">
          <span className="text-[12rem] font-black text-muted-foreground/[0.05] leading-none">
            {code}
          </span>
        </div>
        
        <div className="z-10 flex flex-col items-center gap-8">
          <div className="space-y-4">
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
              {title ?? t("pages.notFound")}
            </h1>
            <p className="text-lg text-muted-foreground max-w-[400px] leading-relaxed">
              {message ?? t("pages.notFoundHint")}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
            <Button 
              variant="outline" 
              size="lg"
              className="w-full sm:w-40 gap-2 rounded-full border-2 transition-all hover:bg-muted"
              onClick={() => navigate(-1)}
            >
              <ArrowLeftIcon className="size-4" />
              {t("pages.goBack")}
            </Button>
            <Button 
              size="lg"
              className="w-full sm:w-40 gap-2 rounded-full shadow-lg transition-all hover:scale-105"
              onClick={() => navigate("/")}
            >
              <HomeIcon className="size-4" />
              {t("pages.home")}
            </Button>
          </div>
        </div>
      </div>

      {/* Decorative background blur */}
      <div className="fixed -top-24 -left-24 size-96 rounded-full bg-primary/5 blur-3xl -z-10" />
      <div className="fixed -bottom-24 -right-24 size-96 rounded-full bg-primary/5 blur-3xl -z-10" />
    </div>
  );
}

