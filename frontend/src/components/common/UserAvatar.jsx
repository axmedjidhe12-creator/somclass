import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { initials } from "@/lib/format";

export function UserAvatar({ name, src, className, fallbackClassName }) {
  return (
    <Avatar className={className}>
      <AvatarImage src={src || undefined} alt="" />
      <AvatarFallback className={fallbackClassName}>{initials(name)}</AvatarFallback>
    </Avatar>
  );
}
