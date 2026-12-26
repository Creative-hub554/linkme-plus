# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary: creators and independent sellers.** A person with an audience and something to sell — a designer shipping a UI kit, a maker selling hardware, a photographer taking commissions. They arrive to publish, be discovered, and convert attention into income, and they are doing it alone: no marketing team, no separate storefront platform, no ad manager. Their job is to run a whole small business out of one profile.

Secondary audiences, all confirmed by the product requirements: buyers browsing and contacting sellers; employers posting roles and reviewing applicants; page and group administrators growing and moderating a community; advertisers buying banner placements; platform administrators handling reports, categories, and campaign review.

## Product Purpose

LinkMe+ is a social platform for creators and independent sellers: publish content and short video, build an audience, sell products and services, find work, and run communities, with paid banner placements funding the platform.

It exists so that an independent creator does not have to stitch a social account, a shop, a portfolio, and an ad account together to make a living. Success for the current phase is growth with real users: members publishing, listing, hiring, and joining communities — and coming back.

## Positioning

**One identity across social, commerce, and work.** The same profile, audience, and reputation carry across posting, selling, hiring, and applying. There is no separate storefront account and no separate CV site: a seller's marketplace reputation and a creator's audience are the same asset, and a member moving between those activities never re-establishes who they are.

A neighbouring product could not truthfully claim this, because each one is built on the opposite assumption — LinkedIn separates the professional from the commercial, marketplace platforms separate the transaction from the social graph, and a storefront host separates the shop from the audience.

## Operating Context

- **Responsive web, first release.** Public discovery happens before sign-in; the authenticated experience is the app.
- **Content and commerce are peer-to-peer.** Marketplace transactions are buyer/seller agreements that happen off-platform; LinkMe+ is not the merchant of record.
- **Publishing spans text, image, video, and short video**, with limits, processing state, and moderation before distribution where required.
- **Messages are the handoff.** A buyer who finds a listing messages the seller; an employer and an applicant connect the same way.
- **Advertising is sold as fixed banner placements and Boosted Posts**, reviewed before delivery, and always labelled Sponsored or Advertisement.
- **A design preview exists alongside the product** at `/design` — a motion-led concept shell with its own mock data, used to explore visual direction. It is not the production experience.

## Capabilities and Constraints

Confirmed as in scope: accounts, profiles, privacy and blocking, feed and short video, pages and groups, marketplace with an Inventory Manager for physical goods, jobs and applications, messaging, notifications, advertising with campaign review and delivery metrics, reporting and moderation, and an administrator surface.

Technical constraints: Next.js on React 19, TypeScript, Tailwind CSS v4, Radix primitives, and Framer Motion; Postgres via Drizzle; Supabase for authentication and storage; S3-compatible object storage; deployed on Cloudflare. Authorization is enforced server-side on every request — clients never decide whether an action is permitted.

Undecided or explicitly absent: no native mobile app in the first release; Telegram login is prepared but inactive; personalized recommendations require recorded consent.

## Brand Commitments

The name **LinkMe+** and the wordmark are fixed. The product voice is direct and plain — it states what a feature does rather than selling it. Legal and policy surfaces (terms, privacy, cookies, ad policy, safety, report) are published and binding, so future work must not rewrite them casually or invent policy claims.

`DESIGN.md` records the visual direction and is the authority on it; this document deliberately does not.

## Evidence on Hand

- `docs/postbase-product-requirements.md` — the authoritative feature and role requirements.
- `ARCHITECTURE.md` — module boundaries, data model, and authorization rules.
- `ROADMAP.md` — phased delivery with exit criteria per phase.
- `docs/production-release-status.md` and `docs/launch-readiness-2026-11-09.md` — real release history and smoke tests against `https://linkmeplus.com`.
- `DESIGN.md` — the visual and interaction direction.
- Design media in `public/design-media/` (`ambient`, `terracotta`, `keyboard`, `community-hero`, `camera`).

Absent and not to be fabricated: no real customer testimonials, no press coverage, no published user counts or growth metrics, no pricing tiers, and no third-party benchmarks. The seeded content throughout the app and the `/design` preview is mock data, not evidence of traction.

## Product Principles

1. **One identity, many activities.** Never make a member re-establish who they are when they move from posting to selling to hiring. Reputation and audience are carried, not rebuilt.
2. **Trust before growth.** Moderation, reporting, privacy controls, and labelled advertising are product surface, not overhead — they are what makes a peer-to-peer platform safe enough to transact on.
3. **Complete journeys, not screens.** Ship the whole path — discover, contact, transact, apply, moderate — rather than isolated pages that look finished.
4. **The creator is a business of one.** Assume no team, no budget, and no patience for tooling that needs a second dashboard.
5. **Advertising stays honest.** Paid placement is always labelled, reviewable, and under the viewer's control.

## Accessibility & Inclusion

WCAG 2.2 AA is the stated baseline, with touch targets of at least 44×44 CSS pixels, usable keyboard focus, and no interaction that depends on hover alone. Honouring `prefers-reduced-motion` is required, not optional — the motion-led surfaces must degrade to a still, readable state.
