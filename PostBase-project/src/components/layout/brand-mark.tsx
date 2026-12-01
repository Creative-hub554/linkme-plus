import Link from "next/link";
import { Link as LinkIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandMark({ href = "/", compact = false, className }: { href?: string; compact?: boolean; className?: string }) {
  return (
    <Link href={href} className={cn("postbase-brand inline-flex items-center gap-2.5", className)} aria-label="LinkMe+ home">
      <span className="postbase-brand-icon" aria-hidden="true"><LinkIcon className="size-[18px]" strokeWidth={2.5} /></span>
      {!compact && <span className="postbase-wordmark">LinkMe<span className="text-brand-blue">+</span></span>}
    </Link>
  );
}
