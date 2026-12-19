import { permissionGroupLabel, permissionLabel } from "@/i18n";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

/**
 * Grouped permission checkboxes. `selected` and `locked` are Sets of ids;
 * locked ones are ticked and cannot be changed.
 */
export function PermissionPicker({ groups, selected, locked = new Set(), onChange }) {
  const toggle = (id, checked) => {
    const next = new Set(selected);
    if (checked) next.add(id);
    else next.delete(id);
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-3">
      {groups.map(({ id: groupId, category, permissions }) => (
        <div key={groupId} className="overflow-hidden rounded-lg border">
          <p className="border-b bg-muted/50 px-3 py-2 text-sm font-medium">{permissionGroupLabel(category)}</p>
          <div className="grid grid-cols-1 gap-x-4 p-3 sm:grid-cols-2">
            {permissions.map(({ id, permission }) => (
              <Label key={id} className="flex min-h-10 items-center gap-2 font-normal">
                <Checkbox
                  checked={locked.has(id) || selected.has(id)}
                  disabled={locked.has(id)}
                  onCheckedChange={(checked) => toggle(id, checked)}
                />
                {permissionLabel(permission)}
              </Label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
