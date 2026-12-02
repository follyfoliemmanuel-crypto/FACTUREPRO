import Link from "next/link";
import { BrandMark } from "@/components/layout/brand-mark";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background p-4">
      <Link href="/" className="mb-6">
        <BrandMark />
      </Link>
      <div className="w-full max-w-sm rounded-2xl border bg-card p-6 shadow-card">{children}</div>
    </div>
  );
}
