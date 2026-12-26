"use client";

import Link from "next/link";
import { ArrowUpRight, Check, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/layout/brand-mark";

interface AuthShellProps {
  mode: "login" | "register";
  children: React.ReactNode;
  liveVisual?: React.ReactNode;
}

function LoginWordmark({ onDark = false }: { onDark?: boolean }) {
  return <BrandMark className={cn(onDark && "postbase-brand-on-dark")} />;
}

export function AuthShell({ mode, children, liveVisual }: AuthShellProps) {
  const isRegister = mode === "register";
  const minHeight = isRegister ? "min-h-[calc(100vh-56px)]" : "min-h-dvh";

  return (
    <div className={cn("page-enter relative overflow-hidden bg-surface-light-blue", minHeight)}>
      <div className="ambient-pulse pointer-events-none absolute -left-32 top-10 h-80 w-80 rounded-full bg-brand-purple/10 blur-3xl" />
      <div className="ambient-pulse motion-delay-200 pointer-events-none absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-brand-blue/10 blur-3xl" />
      <div className={cn("mx-auto grid max-w-7xl items-center gap-10 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_460px] lg:gap-20 lg:px-8 lg:py-12", minHeight)}>
        <section className="soft-float relative hidden overflow-hidden rounded-[2rem] bg-ink-800 p-10 text-white shadow-2xl shadow-navy-900/10 lg:flex lg:min-h-[650px] lg:flex-col lg:justify-between">
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-purple/30 blur-2xl" />
          <div className="absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-brand-blue/30 blur-2xl" />
          <div className="relative">
            {isRegister ? (
              <BrandMark className="postbase-brand-on-dark" />
            ) : <LoginWordmark onDark />}
            <div className="mt-20 max-w-md">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white/80 backdrop-blur">
                <Sparkles className="h-3.5 w-3.5 text-brand-purple-light" /> Built for meaningful connections
              </div>
              <h1 className="text-4xl font-bold leading-[1.08] tracking-tight xl:text-5xl">
                {isRegister ? "Your next chapter starts here." : "Good to see you again."}
              </h1>
              <p className="mt-5 text-base leading-7 text-navy-200">
                One polished home for your people, ideas, work, and opportunities.
              </p>
            </div>
            {liveVisual && <div className="relative mt-8">{liveVisual}</div>}
          </div>
          <div className="relative space-y-3">
            {["Connect with people who get it", "Discover work, groups, and ideas", "Create a profile that feels like you"].map((item) => (
              <div key={item} className="flex items-center gap-3 text-sm text-ink-100">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-blue/80"><Check className="h-3 w-3" /></span>
                {item}
              </div>
            ))}
            <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-5 text-xs text-navy-300">
              <span>Trusted by a growing community</span>
              <ArrowUpRight className="h-4 w-4" />
            </div>
          </div>
        </section>

        <section className="w-full">
          <div className="mb-6 flex items-center justify-between gap-3 lg:hidden">
            {isRegister ? (
              <BrandMark />
            ) : <LoginWordmark />}
            <Link href={isRegister ? "/login" : "/register"} className="text-sm font-semibold text-brand-blue">
              {isRegister ? "Sign in" : "Create account"}
            </Link>
          </div>
          <div className="mb-6 lg:hidden">{liveVisual}</div>
          {children}
        </section>
      </div>
    </div>
  );
}
