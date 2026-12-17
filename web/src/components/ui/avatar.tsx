import { User } from "lucide-react";
import { cn, initials } from "@/lib/utils";

const SIZE_CLASSES = {
  sm: "size-ds-control-sm text-ds-sm",
  md: "size-ds-control text-ds-sm",
  lg: "size-ds-xl text-ds-base",
} as const;

/** Round person avatar: the photo when there is one, otherwise the person's initials. */
export function Avatar({
  name,
  src,
  size = "md",
  decorative = false,
  className,
}: {
  name: string;
  src?: string;
  size?: keyof typeof SIZE_CLASSES;
  /** True when the name is already shown next to the avatar. */
  decorative?: boolean;
  className?: string;
}) {
  const base = cn("shrink-0 rounded-ds-full", SIZE_CLASSES[size], className);
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={decorative ? "" : name} className={cn(base, "object-cover")} />;
  }
  return (
    <span
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : name}
      className={cn(base, "flex items-center justify-center bg-ds-primary-bg text-ds-primary-text-active")}
    >
      {initials(name) || <User className="size-ds-control-xs" />}
    </span>
  );
}
