import { useTranslation } from "react-i18next";
import { ContentPanel } from "@/components/common/ContentPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useBranding } from "@/hooks/useBranding";

export function BrandingPreview() {
  const { t } = useTranslation();
  const branding = useBranding();

  return (
    <ContentPanel
      className="self-start lg:sticky lg:top-4"
      title={t("branding.preview")}
      description={t("branding.previewHint")}
    >
      <div className="flex flex-col gap-4">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-lg font-semibold">{branding.appName}</p>
          <p className="text-sm text-muted-foreground">{branding.tagline}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {["default", "secondary", "outline", "destructive"].map((variant) => (
            <Button key={variant} variant={variant}>
              {t("branding.sampleButton")}
            </Button>
          ))}
        </div>
        <Input placeholder={t("branding.sampleField")} aria-label={t("branding.sampleField")} />
        <div className="flex flex-wrap gap-2">
          {["default", "secondary", "outline", "destructive"].map((variant) => (
            <Badge key={variant} variant={variant}>
              {t("branding.sampleText")}
            </Badge>
          ))}
        </div>
      </div>
    </ContentPanel>
  );
}
