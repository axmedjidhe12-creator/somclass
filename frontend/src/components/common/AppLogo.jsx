import { cn } from "@/lib/utils";

/** The mark of SOMclass, beside its name. */
export const AppLogo = ({ className }) => <img src="/logo.svg" alt="" className={cn("size-8 shrink-0", className)} />;
