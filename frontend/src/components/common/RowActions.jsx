import { useTranslation } from "react-i18next";
import { MoreVerticalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** The "⋮" menu of a table row. actions: [{ label, icon, onSelect, destructive }] */
export function RowActions({ actions }) {
  const { t } = useTranslation();
  const visible = actions.filter(Boolean);
  if (!visible.length) return null;

  return (
    <div className="flex justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon">
              <MoreVerticalIcon />
              <span className="sr-only">{t("common.openMenu")}</span>
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-auto">
          {visible.map(({ label, icon: Icon, onSelect, destructive }) => (
            <DropdownMenuItem
              key={label}
              variant={destructive ? "destructive" : "default"}
              onClick={onSelect}
            >
              <Icon />
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
