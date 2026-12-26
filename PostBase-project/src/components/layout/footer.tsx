import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-surface-border bg-card text-muted-foreground">
      <div className="mx-auto max-w-7xl px-4 py-10">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
          <div>
            <h3 className="mb-3 text-sm font-semibold tracking-tight text-foreground">LinkMe+</h3>
            <ul className="space-y-2 text-sm">
              <li><Link href="/about" className="transition-colors hover:text-foreground">About</Link></li>
              <li><Link href="/careers" className="transition-colors hover:text-foreground">Careers</Link></li>
              <li><Link href="/press" className="transition-colors hover:text-foreground">Press</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold text-foreground">Product</h3>
            <ul className="space-y-2 text-sm">
              <li><Link href="/marketplace" className="transition-colors hover:text-foreground">Marketplace</Link></li>
              <li><Link href="/jobs" className="transition-colors hover:text-foreground">Jobs</Link></li>
              <li><Link href="/groups" className="transition-colors hover:text-foreground">Groups</Link></li>
              <li><Link href="/ads" className="transition-colors hover:text-foreground">Advertising</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold text-foreground">Support</h3>
            <ul className="space-y-2 text-sm">
              <li><Link href="/help" className="transition-colors hover:text-foreground">Help Center</Link></li>
              <li><Link href="/safety" className="transition-colors hover:text-foreground">Safety Center</Link></li>
              <li><Link href="/report" className="transition-colors hover:text-foreground">Report Issue</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold text-foreground">Legal</h3>
            <ul className="space-y-2 text-sm">
              <li><Link href="/terms" className="transition-colors hover:text-foreground">Terms of Service</Link></li>
              <li><Link href="/privacy" className="transition-colors hover:text-foreground">Privacy Policy</Link></li>
              <li><Link href="/cookies" className="transition-colors hover:text-foreground">Cookie Policy</Link></li>
              <li><Link href="/ad-policy" className="transition-colors hover:text-foreground">Advertising Policy</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-8 border-t border-surface-border pt-4 text-center text-sm">
          &copy; {new Date().getFullYear()} LinkMePlus. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
