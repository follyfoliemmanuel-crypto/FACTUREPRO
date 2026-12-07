import Image from "next/image";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center", className)}>
      <Image
        src="/logo.png"
        alt="FACTURE PRO"
        width={320}
        height={120}
        className="h-14 w-auto max-w-[280px] shrink-0 object-contain sm:h-16 sm:max-w-[320px] lg:h-[72px] lg:max-w-[360px]"
        priority
      />
    </span>
  );
}
