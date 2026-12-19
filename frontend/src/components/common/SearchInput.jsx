import { useEffect, useState } from "react";
import { SearchIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const WAIT_MS = 350;

/** Search box that reports once the user stops typing, to spare the network. */
export function SearchInput({ onSearch, className, ...props }) {
  const [text, setText] = useState("");
  const [reported, setReported] = useState("");

  useEffect(() => {
    if (text.trim() === reported) return undefined;
    const timer = setTimeout(() => {
      setReported(text.trim());
      onSearch(text.trim());
    }, WAIT_MS);
    return () => clearTimeout(timer);
  }, [text, reported, onSearch]);

  return (
    <div className={cn("relative w-full", className)}>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" value={text} onChange={(event) => setText(event.target.value)} className="pl-8" {...props} />
    </div>
  );
}
