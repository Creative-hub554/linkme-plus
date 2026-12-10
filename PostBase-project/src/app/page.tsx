"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Briefcase, Globe2, ShoppingBag, Sparkles } from "lucide-react";
import { LiveProductPreview } from "@/components/landing/live-product-preview";

const features = [
  { icon: Globe2, title: "Social, without the noise", description: "A calmer feed for ideas, updates, and conversations that matter." },
  { icon: ShoppingBag, title: "Buy and sell with confidence", description: "Find great products and connect directly with people you trust." },
  { icon: Briefcase, title: "Move your career forward", description: "Discover roles, share your work, and meet your next collaborator." },
  { icon: Sparkles, title: "Make your profile yours", description: "Create a presence with Cover Studio and expressive profile tools." },
];

const stats = [
  { value: "50K+", label: "members" },
  { value: "10K+", label: "posts every day" },
  { value: "2K+", label: "communities" },
  { value: "4.9/5", label: "community rating" },
];

export default function LandingPage() {
  return (
    <div>
      <section className="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14 md:pb-20 lg:px-8 lg:pb-28 lg:pt-24">
        <div className="grid items-center gap-12 md:grid-cols-[0.94fr_1.06fr] lg:gap-16">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Social · Marketplace · Careers · Communities
            </p>
            <h1 className="mt-4 max-w-xl text-4xl font-bold leading-[1.04] text-navy-900 sm:text-5xl lg:text-[3.65rem]">
              Where your people, work, and ideas live together.
            </h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
              LinkMePlus keeps your community, your storefront, and your career
              in one place — organized, calm, and yours.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="h-12 px-6">
                <Link href="/register">Create your account</Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="h-12 bg-card px-6">
                <Link href="/login">Sign in</Link>
              </Button>
            </div>
            <p className="mt-8 max-w-md border-l-2 border-surface-border pl-4 text-sm leading-6 text-muted-foreground">
              Free to join. No algorithm games, no pay-to-reach feed — just the
              people and work you chose to follow.
            </p>
          </div>

          <LiveProductPreview />
        </div>
      </section>

      <section className="border-y border-surface-border bg-card">
        <div className="mx-auto grid max-w-7xl grid-cols-2 divide-surface-border px-4 sm:grid-cols-4 sm:px-6 lg:divide-x lg:px-8">
          {stats.map((stat, index) => (
            <div
              key={stat.label}
              className={
                "px-2 py-6 sm:py-8 lg:px-8 " +
                (index < 2 ? "border-b border-surface-border sm:border-b-0 " : "") +
                (index % 2 === 0 ? "border-r border-surface-border sm:border-r-0" : "")
              }
            >
              <p className="text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">{stat.value}</p>
              <p className="mt-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="grid gap-10 md:grid-cols-[minmax(0,20rem)_1fr] md:gap-16">
          <div>
            <h2 className="text-3xl font-bold text-navy-900 sm:text-4xl">A more useful kind of social.</h2>
            <p className="mt-4 text-base leading-7 text-muted-foreground">
              Not another feed to doom-scroll. LinkMePlus gives each part of your
              life its own room — and keeps them connected.
            </p>
          </div>
          <ul className="grid gap-x-10 sm:grid-cols-2">
            {features.map((feature) => (
              <li key={feature.title} className="border-t border-surface-border py-6">
                <div className="flex items-center gap-2.5 text-navy-800">
                  <feature.icon className="h-4 w-4 text-brand-blue" strokeWidth={2.25} />
                  <h3 className="text-base font-semibold">{feature.title}</h3>
                </div>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{feature.description}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8 lg:pb-28">
        <div className="postbase-cta overflow-hidden px-6 py-12 sm:px-12 lg:px-16 lg:py-16">
          <div className="grid items-center gap-8 lg:grid-cols-[1fr_auto]">
            <div>
              <h2 className="max-w-xl text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Bring your next good idea to life.
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-7 text-blue-100">
                Create your free profile and start building your corner of LinkMePlus today.
              </p>
            </div>
            <Button asChild size="lg" className="h-12 bg-white px-6 text-blue-950 hover:bg-blue-50">
              <Link href="/register">Get started</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
