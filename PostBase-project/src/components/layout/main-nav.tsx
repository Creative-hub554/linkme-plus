"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { Search, Menu, X, LogOut, LogIn, UserPlus, Settings, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { DisclosureButton } from "@/components/ui/disclosure-button";
import { ThemeMenuItems } from "@/components/layout/theme-menu-items";
import { ThemeChoiceGroup } from "@/components/shared/theme-choice-group";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { signOut } from "@/lib/auth-client";
import { NotificationBell } from "@/components/realtime/notification-bell";
import { AuthTransitionOverlay } from "@/components/auth/auth-transition-overlay";
import { isNavItemActive, mainNavItems, socialNavItems, visibleNavItems } from "@/lib/nav-items";
import { BrandMark } from "@/components/layout/brand-mark";

export function MainNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, isLoading, user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const editorial = ["/feed", "/jobs", "/marketplace"].some((root) => pathname === root || pathname.startsWith(root + "/"));
  const [signingOut, setSigningOut] = useState(false);
  const avatarUrl = user?.image ?? user?.user_metadata?.avatar_url ?? user?.user_metadata?.picture ?? undefined;
  const displayName = user?.name ?? user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? "User";

  useEffect(() => {
    if (!mobileOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      setMobileOpen(false);
      menuTrigger.current?.focus();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [mobileOpen]);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    await new Promise((resolve) => window.setTimeout(resolve, 700));
    await signOut();
    router.push("/");
    router.refresh();
  };

  return (
    <>
      {signingOut && <AuthTransitionOverlay mode="logout" />}
      <header className={cn("sticky top-0 z-50 w-full border-b border-surface-border bg-card/95 backdrop-blur", editorial && "community-masthead")}>
      <div className="mx-auto flex min-h-16 max-w-[1520px] items-center justify-between gap-4 px-4 sm:px-6">
        {/* Logo */}
        <div className="flex shrink-0 items-center gap-5">
          <BrandMark href={isAuthenticated ? "/profile" : "/"} className={editorial ? "community-wordmark" : undefined} />
          <span className="hidden text-sm font-semibold tracking-wide text-navy-500 xl:inline">Connect&nbsp;&nbsp;•&nbsp;&nbsp;Share&nbsp;&nbsp;•&nbsp;&nbsp;Build&nbsp;&nbsp;•&nbsp;&nbsp;Grow</span>
        </div>

        {/* The labelled global search the reference puts in the masthead. A
            plain GET form: it lands on /search?q=… whether or not scripts
            have run, and the results page owns the actual searching. */}
        <form action="/search" role="search" className="hidden min-w-0 flex-1 justify-center px-2 lg:flex">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              type="search"
              name="q"
              aria-label="Search LinkMe+"
              placeholder="Search people, jobs, listings"
              className="h-10 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </form>

        {/* Desktop Nav. Members see all three modules; a visitor sees the two
            that are theirs to browse — the rule lives in nav-items, not here. */}
        <nav className="hidden md:flex items-center gap-1">
          {visibleNavItems(mainNavItems, isAuthenticated).map((item) => {
              const isActive = isNavItemActive(pathname, item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  // Where the reader already is, said rather than only tinted.
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors",
                    isActive
                      ? "bg-accent text-primary"
                      : "text-navy-600 hover:bg-accent hover:text-primary"
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

        {/* Right side */}
        <div className="flex items-center gap-2">
          {isLoading ? (
            <div className="h-8 w-8 rounded-full bg-muted animate-pulse" />
          ) : isAuthenticated ? (
            <>
              {/* The masthead search field carries desktop search; this compact
                  icon keeps it reachable on a phone, where the field is hidden. */}
              <IconButton label="Search" href="/search" className={editorial ? "inline-flex" : "flex lg:hidden"}>
                <Search className="h-4 w-4" />
              </IconButton>
              <NotificationBell />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="relative h-8 w-8 rounded-full">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={avatarUrl} alt={displayName} />
                      <AvatarFallback>{displayName[0] || "U"}</AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56" align="end">
                  <div className="flex items-center justify-start gap-2 p-2">
                    <div className="flex flex-col space-y-1 leading-none">
                      <p className="font-medium">{displayName}</p>
                      <p className="text-xs text-muted-foreground">{user?.email}</p>
                    </div>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/profile">Profile</Link>
                  </DropdownMenuItem>
                  {/* The shelf the heart writes to. A member-only page behind
                      the account's own menu, like Profile and Settings — the
                      middleware turns a typed URL around the same way. */}
                  <DropdownMenuItem asChild>
                    <Link href="/marketplace/saved">
                      <Heart className="mr-2 h-4 w-4" />
                      Saved listings
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/settings">
                      <Settings className="mr-2 h-4 w-4" />
                      Settings
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/pages/new">Create a Page</Link>
                  </DropdownMenuItem>
                  {/* The studio lives on the profile now, as a tab of the member's
                      own — this is the shortcut to it rather than a page of its
                      own, which is why it names the tab it lands on. */}
                  <DropdownMenuItem asChild>
                    <Link href="/profile?tab=cover">Cover studio</Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  {/* Switching the theme without leaving the page. The items are
                      their own component so that `useTheme` is only reached
                      while this menu is on screen — see its own comment. */}
                  <ThemeMenuItems />
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleSignOut}>
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  Sign In
                </Button>
              </Link>
              <Link href="/register">
                <Button size="sm">Sign Up</Button>
              </Link>
            </div>
          )}

          {/* Mobile menu button. The swap between a hamburger and an × is the
              whole of what said whether the panel below was open, and the button
              had no name at all, so it announced nothing but "button". The
              panel's `id` and the open state are passed once, in one place, and
              the component writes both attributes. */}
          <DisclosureButton
            ref={menuTrigger}
            open={mobileOpen}
            controls="mobile-nav"
            label={mobileOpen ? "Close menu" : "Open menu"}
            className={cn("md:hidden", editorial && "community-menu-trigger")}
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}{editorial && <span aria-hidden="true">Menu</span>}
          </DisclosureButton>
        </div>
      </div>

      {/* Mobile Nav. The panel opens for everyone: a visitor's hamburger used
          to be a control that opened nothing. What it lists follows the
          session — the public modules and the theme for all, and the account's
          own door where one exists. */}
      {mobileOpen && (
        <div id="mobile-nav" className={cn("ui-mobile-panel md:hidden border-t border-surface-border bg-card", editorial && "community-mobile-menu")}>
          <nav aria-label="Mobile navigation" className="flex flex-col p-2">
            {visibleNavItems(mainNavItems, isAuthenticated).map((item) => {
              const isActive = isNavItemActive(pathname, item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors",
                    isActive
                      ? "bg-accent text-primary"
                      : "text-navy-600 hover:bg-accent"
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
            {/* The theme, reachable on a phone. The desktop nav reaches the
                same three choices through the account menu, and that menu is
                not in this panel — so they sit here in the open rather than
                behind a second layer. The panel stays open on a choice on
                purpose: it is drawn from the same tokens as the page, so the
                change is visible right here, and closing on it would hide the
                only feedback there is. */}
            {editorial && isAuthenticated && (
              <div className="community-menu-links">
                {socialNavItems.filter((item) => item.href !== "/feed").map((item) => (
                  <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)}>
                    <item.icon aria-hidden="true" className="size-4" />{item.label}
                  </Link>
                ))}
                <Link href="/settings" onClick={() => setMobileOpen(false)}>
                  <Settings aria-hidden="true" className="size-4" />Settings
                </Link>
              </div>
            )}
            <div className="border-t mt-2 px-3 pb-1 pt-3">
              <ThemeChoiceGroup />
            </div>
            {isAuthenticated ? (
              <div className="border-t mt-2 pt-2">
                <button
                  onClick={handleSignOut}
                  className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 w-full"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            ) : (
              <div className="border-t mt-2 pt-2">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-navy-600 hover:bg-navy-50"
                >
                  <LogIn className="h-4 w-4" />
                  Sign In
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-brand-blue hover:bg-brand-blue/10"
                >
                  <UserPlus className="h-4 w-4" />
                  Sign Up
                </Link>
              </div>
            )}
          </nav>
        </div>
      )}
      </header>
    </>
  );
}
