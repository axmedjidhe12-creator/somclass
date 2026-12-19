import { useEffect, useRef, useState } from "react";
import { useDispatch, useStore } from "react-redux";
import { useTranslation } from "react-i18next";
import { RotateCcwIcon, SaveIcon } from "lucide-react";
import { ContentPanel } from "@/components/common/ContentPanel";
import { PageContainer } from "@/components/common/PageContainer";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUpdateBrandingMutation } from "@/features/settings/api/brandingApiSlice";
import { BrandingPreview } from "@/features/settings/components/BrandingPreview";
import { ColorInputField } from "@/features/settings/components/ColorInputField";
import {
  selectBranding,
  setBranding,
  setBrandingColor,
  setBrandingField,
} from "@/features/settings/store/brandingSlice";
import {
  COLOR_FIELDS,
  CONTROL_SIZE_OPTIONS,
  DEFAULT_BRANDING,
  FONT_FAMILIES,
  FONT_SIZE_OPTIONS,
  RADIUS_OPTIONS,
} from "@/features/settings/utils/brandingDefaults";
import { useApiAction } from "@/hooks/useApiAction";
import { useBranding } from "@/hooks/useBranding";

function TextField({ name, label }) {
  const dispatch = useDispatch();
  const branding = useBranding();

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        value={branding[name]}
        onChange={(event) => dispatch(setBrandingField({ key: name, value: event.target.value }))}
      />
    </div>
  );
}

/** options: [{ value, label }] */
function ChoiceField({ name, label, options }) {
  const dispatch = useDispatch();
  const branding = useBranding();

  const handleChange = (event) => {
    const { value } = options.find((option) => String(option.value) === event.target.value);
    dispatch(setBrandingField({ key: name, value }));
  };

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <NativeSelect id={name} value={String(branding[name])} onChange={handleChange} className="w-full">
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={String(option.value)}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

/** Changes show at once everywhere; leaving without saving puts the old look back. */
export default function AppearancePage() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const store = useStore();
  const run = useApiAction();
  const branding = useBranding();
  const saved = useRef(null);
  const [colorMode, setColorMode] = useState("light");
  const [updateBranding, { isLoading }] = useUpdateBrandingMutation();

  useEffect(() => {
    saved.current = selectBranding(store.getState());
    return () => dispatch(setBranding(saved.current));
  }, [dispatch, store]);

  const save = async (next, message) => {
    const result = await run(updateBranding(next), message);
    if (!result) return;
    saved.current = result.branding;
    dispatch(setBranding(result.branding));
  };

  const sizes = (keys) => keys.map((key) => ({ value: key, label: t(`branding.size.${key}`) }));

  return (
    <PageContainer>
      <PageHeader title={t("branding.title")} description={t("branding.subtitle")}>
        <Button
          variant="outline"
          onClick={() => save(DEFAULT_BRANDING, t("branding.resetDone"))}
          disabled={isLoading}
        >
          <RotateCcwIcon />
          {t("branding.reset")}
        </Button>
        <Button onClick={() => save(branding, t("common.saved"))} disabled={isLoading}>
          {isLoading ? <Spinner /> : <SaveIcon />}
          {t("common.save")}
        </Button>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <ContentPanel title={t("branding.identity")} description={t("branding.identityHint")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField name="appName" label={t("branding.appName")} />
              <TextField name="tagline" label={t("branding.tagline")} />
            </div>
          </ContentPanel>

          <ContentPanel title={t("branding.typography")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <ChoiceField
                name="fontFamily"
                label={t("branding.fontFamily")}
                options={Object.keys(FONT_FAMILIES).map((key) => ({
                  value: key,
                  label: key.charAt(0).toUpperCase() + key.slice(1),
                }))}
              />
              <ChoiceField
                name="fontSize"
                label={t("branding.fontSize")}
                options={Object.keys(FONT_SIZE_OPTIONS).map((key) => ({
                  value: key,
                  label: t(`branding.size.${key === "base" ? "md" : key}`),
                }))}
              />
              <ChoiceField
                name="controlSize"
                label={t("branding.controlSize")}
                options={sizes(CONTROL_SIZE_OPTIONS)}
              />
              <ChoiceField
                name="radius"
                label={t("branding.radius")}
                options={RADIUS_OPTIONS.map(({ key, value }) => ({ value, label: t(`branding.size.${key}`) }))}
              />
            </div>
          </ContentPanel>

          <ContentPanel title={t("branding.colors")} description={t("branding.colorsHint")}>
            <Tabs value={colorMode} onValueChange={setColorMode} className="gap-4">
              <TabsList>
                <TabsTrigger value="light">{t("branding.lightMode")}</TabsTrigger>
                <TabsTrigger value="dark">{t("branding.darkMode")}</TabsTrigger>
              </TabsList>
              {["light", "dark"].map((mode) => (
                <TabsContent key={mode} value={mode}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {COLOR_FIELDS.map((key) => (
                      <ColorInputField
                        key={key}
                        id={`${mode}-${key}`}
                        label={t(`branding.color.${key}`)}
                        value={branding.colors[mode][key]}
                        onChange={(value) => dispatch(setBrandingColor({ mode, key, value }))}
                      />
                    ))}
                  </div>
                </TabsContent>
              ))}
            </Tabs>
          </ContentPanel>
        </div>

        <BrandingPreview />
      </div>
    </PageContainer>
  );
}
