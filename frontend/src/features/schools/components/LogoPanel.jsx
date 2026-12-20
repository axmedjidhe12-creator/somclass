import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { ImageIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { ContentPanel } from "@/components/common/ContentPanel";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useSaveLogoMutation } from "@/features/schools/api/schoolsApiSlice";
import { useApiAction } from "@/hooks/useApiAction";

/** The logo on receipts, report cards and the menu. Saved as soon as it is chosen. */
export function LogoPanel({ url, onSaved }) {
  const { t } = useTranslation();
  const run = useApiAction();
  const [saveLogo, { isLoading }] = useSaveLogoMutation();
  const input = useRef(null);

  const save = async (file) => {
    const body = new FormData();
    if (file) body.append("file", file);
    if (await run(saveLogo(body), t("common.saved"))) onSaved();
  };
  const choose = (event) => {
    const [file] = event.target.files;
    // So that the same file can be chosen again
    event.target.value = "";
    if (file) save(file);
  };

  return (
    <ContentPanel title={t("schools.logo")} description={t("schools.logoHint")}>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex size-24 items-center justify-center overflow-hidden rounded-lg border bg-white">
          {url ? (
            <img src={url} alt={t("schools.logo")} className="size-full object-contain" />
          ) : (
            <ImageIcon className="size-8 text-neutral-400" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            aria-label={t("schools.logo")}
            onChange={choose}
          />
          <Button variant="outline" disabled={isLoading} onClick={() => input.current.click()}>
            {isLoading ? <Spinner /> : <UploadIcon />}
            {t(url ? "schools.logoChange" : "schools.logoAdd")}
          </Button>
          {url ? (
            <Button variant="ghost" disabled={isLoading} onClick={() => save(null)}>
              <Trash2Icon />
              {t("common.remove")}
            </Button>
          ) : null}
        </div>
      </div>
    </ContentPanel>
  );
}
