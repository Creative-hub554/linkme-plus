import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { LinkMeDesign } from "@/components/linkme-design/linkme-design";

export const metadata: Metadata = {
  title: "LinkMe+ Design Preview",
  robots: { index: false, follow: false },
};

export default function DesignLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="relative z-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-slate-950 px-4 py-2 text-sm text-white">
        <p>Design preview with sample data. Changes reset when you reload.</p>
        <Link href="/" className="font-semibold underline underline-offset-4">
          Go to LinkMe+
        </Link>
      </div>
      <Suspense
        fallback={<main aria-busy="true">Loading design preview…</main>}
      >
        <LinkMeDesign />
      </Suspense>
      {children}
    </>
  );
}
