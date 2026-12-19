import * as React from "react";
import { useTranslation } from "react-i18next";
import { CameraIcon, Trash2Icon } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Single profile photo control. Choosing a new file replaces the previous
 * selection (and on save, the backend replaces the stored image).
 */
export function ProfileImageField({
  file = null,
  existingUrl = null,
  onChange,
  disabled = false,
  className,
}) {
  const { t } = useTranslation();
  const inputRef = React.useRef(null);

  const previewUrl = React.useMemo(() => {
    if (file instanceof File) return URL.createObjectURL(file);
    return null;
  }, [file]);

  React.useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const displaySrc = previewUrl || existingUrl || null;

  const handleSelect = (event) => {
    const selected = event.target.files?.[0] ?? null;
    if (!selected) return;
    if (!selected.type.startsWith("image/")) return;
    onChange?.(selected);
    event.target.value = "";
  };

  const clearSelection = () => {
    onChange?.(null);
  };

  return (
    <div className={cn("flex items-center gap-4", className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className="group relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
        aria-label={t("users.choosePhoto")}
      >
        <Avatar className="size-20">
          <AvatarImage src={displaySrc ?? undefined} alt="" />
          <AvatarFallback className="bg-muted text-lg">
            <CameraIcon className="size-6 text-muted-foreground" />
          </AvatarFallback>
        </Avatar>
        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
          <CameraIcon className="size-5 text-white" />
        </span>
      </button>

      <div className="flex min-w-0 flex-col gap-2">
        <div>
          <p className="text-sm font-medium">{t("users.photo")}</p>
          <p className="text-xs text-muted-foreground">
            {t("users.photoHint")}
          </p>
          {file ? (
            <p className="mt-1 truncate text-xs text-muted-foreground">
              {file.name}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            <CameraIcon />
            {t("users.choosePhoto")}
          </Button>
          {file ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={clearSelection}
            >
              <Trash2Icon />
              {t("users.clearPhoto")}
            </Button>
          ) : null}
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        disabled={disabled}
        onChange={handleSelect}
      />
    </div>
  );
}
