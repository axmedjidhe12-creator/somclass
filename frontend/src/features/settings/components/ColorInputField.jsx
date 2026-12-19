import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });

/** The colour picker only accepts #rrggbb, so let the browser convert oklch(). */
function toHexColor(value) {
  canvas.clearRect(0, 0, 1, 1);
  canvas.fillStyle = "#000000";
  canvas.fillStyle = value;
  canvas.fillRect(0, 0, 1, 1);
  const [red, green, blue] = canvas.getImageData(0, 0, 1, 1).data;
  return `#${[red, green, blue].map((part) => part.toString(16).padStart(2, "0")).join("")}`;
}

export function ColorInputField({ id, label, value, onChange }) {
  const pickerValue = toHexColor(value);

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="color"
          value={pickerValue}
          onChange={(event) => onChange(event.target.value)}
          className="size-9 shrink-0 cursor-pointer rounded-md border border-input bg-transparent p-0.5"
          aria-label={label}
        />
        <Input
          aria-label={label}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 font-mono text-xs"
          placeholder="#000000"
        />
      </div>
    </div>
  );
}
