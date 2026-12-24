import { cn } from "@/lib/utils";
import { Building2 } from "lucide-react";

/** Neutral company icon. */
export function StoreMark({
  className,
  size = "md",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const dim =
    size === "sm" ? "size-4" : size === "lg" ? "size-8" : "size-5";

  return (
    <span
      className={cn(
        "store-mark inline-grid shrink-0 place-items-center rounded-full text-white",
        dim,
        className,
      )}
      aria-hidden="true"
    >
      <Building2 className={size === "lg" ? "size-4" : "size-3"} strokeWidth={1.7} />
    </span>
  );
}

/** Company name with the Saudi-green mark. */
export function StoreIdentity({
  name,
  className,
  markSize = "md",
  markClassName,
}: {
  name: string;
  className?: string;
  markSize?: "sm" | "md" | "lg";
  markClassName?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <StoreMark size={markSize} className={markClassName} />
      <bdi className="truncate">{name}</bdi>
    </span>
  );
}
