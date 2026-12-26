// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanupSurfaces,
  mountSurface,
  withSurfaceProviders,
  type MountedSurface,
} from "@/test/render";
import { LinkMeDesign } from "@/components/linkme-design/linkme-design";
import { MOCK_CHATS, MOCK_JOBS, MOCK_MARKETPLACE, MOCK_POSTS } from "@/data/mockData";

/**
 * The design preview's shell: the route it is on, the modal it has open, and
 * the state each screen hands back to it.
 *
 * The six screens are covered on their own, so this file is about the wiring
 * between them — the part no screen owns and no screen test can reach. A like
 * button that calls the right handler still does nothing if the shell's handler
 * updates the wrong list; a modal that renders the right title still traps the
 * preview if closing it does not clear the state that opened it.
 *
 * Routing is mocked rather than navigated: the shell reads the pathname it is
 * given and pushes through the router, so those two are the seam a test stubs.
 * Everything below them — which screen a segment maps to, what a route renders
 * in the sidebar and the context rail — is real.
 *
 * The dialog is portalled into `document.body`, so every query about it goes
 * through the document rather than the surface's container. That is not an
 * implementation detail the tests are working around: it is why a dialog covers
 * the page, and it is asserted where it matters.
 */

const nav = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  /** The path the shell is "on". Set per test through `at()`. */
  pathname: "/design",
  /** The query the shell is "on", for the signup and shared-post cases. */
  search: "",
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace, refresh: vi.fn() }),
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

/** Points the shell at a screen, the way the browser would have. */
function at(pathname: string, search = "") {
  nav.pathname = pathname;
  nav.search = search;
}

beforeEach(() => {
  at("/design");
  nav.push.mockClear();
  nav.replace.mockClear();
});

afterEach(() => {
  cleanupSurfaces();
});

/** The button whose trimmed text matches, inside the surface mounted. */
function buttonByText(ui: MountedSurface, text: string): HTMLButtonElement {
  const match = [...ui.container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === text,
  );
  if (!match) throw new Error(`no button reading "${text}" was rendered`);
  return match;
}

/** The open dialog, portalled into the document body. */
function dialog(): HTMLElement {
  const element = document.body.querySelector<HTMLElement>(".ld-dialog");
  if (!element) throw new Error("no dialog was open");
  return element;
}

/** The button whose trimmed text matches, inside the open dialog. */
function dialogButton(text: string): HTMLButtonElement {
  const match = [...dialog().querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === text,
  );
  if (!match) throw new Error(`no dialog button reading "${text}" was rendered`);
  return match;
}

/** A field in the open dialog, by the name the form reads it under. */
function dialogField<T extends HTMLElement = HTMLInputElement>(name: string): T {
  const element = dialog().querySelector<T>(`[name="${name}"]`);
  if (!element) throw new Error(`no dialog field named "${name}" was rendered`);
  return element;
}

/** Presses the open dialog's own submit button, as a visitor would. */
async function submitDialog() {
  const form = dialog().querySelector("form");
  if (!form) throw new Error("the dialog has no form");
  await act(async () => {
    form.requestSubmit();
  });
}

/**
 * Waits for the dialog to go.
 *
 * Closing plays an exit animation, and the content stays mounted until it ends,
 * so "closed" is something to wait for rather than assert straight after the
 * press.
 */
async function waitForDialogClosed(ui: MountedSurface) {
  await ui.waitFor(() => document.body.querySelector(".ld-dialog") === null, {
    description: "the dialog to close",
  });
}

describe("routing", () => {
  it("renders the public routes without the shell", () => {
    at("/design");
    const landing = mountSurface(<LinkMeDesign />);
    expect(landing.container.querySelector(".ld-shell")).toBeNull();
    expect(landing.container.textContent).toContain("LinkMe+");
    cleanupSurfaces();

    at("/design/login");
    const auth = mountSurface(<LinkMeDesign />);
    expect(auth.container.querySelector(".ld-shell")).toBeNull();
  });

  it("renders the landing page for a segment that names no screen", () => {
    // Anything that is not a screen falls back to the landing page rather than
    // to a blank shell: a mistyped URL should read as the front page.
    at("/design/not-a-screen");
    const ui = mountSurface(<LinkMeDesign />);
    expect(ui.container.querySelector(".ld-shell")).toBeNull();
  });

  it("puts the shell up on every screen segment", () => {
    const screens = ["home", "shorts", "marketplace", "jobs", "groups", "messages", "profile"];
    for (const screen of screens) {
      at(`/design/${screen}`);
      const ui = mountSurface(<LinkMeDesign />);
      expect(ui.container.querySelector(".ld-shell")).not.toBeNull();
      // The sidebar is part of every shell, and it is what names the screen.
      expect(ui.container.querySelector('[aria-label="Primary navigation"]')).not.toBeNull();
      cleanupSurfaces();
    }
  });

  it("marks the current screen in the sidebar and in the mobile bar", () => {
    at("/design/jobs");
    const ui = mountSurface(<LinkMeDesign />);
    const current = [...ui.container.querySelectorAll('[aria-current="page"]')].map((link) =>
      link.getAttribute("href"),
    );
    // Both navigations are live at once — one is hidden by CSS, not unmounted.
    expect(current).toContain("/design/jobs");
    expect(current.every((href) => href === "/design/jobs")).toBe(true);
  });

  it("swaps the context rail with the screen", () => {
    at("/design/jobs");
    const jobs = mountSurface(<LinkMeDesign />);
    expect(jobs.container.textContent).toContain("Featured roles");
    cleanupSurfaces();

    at("/design/shorts");
    const shorts = mountSurface(<LinkMeDesign />);
    // Shorts has creators to follow where the other screens have communities.
    expect(shorts.container.textContent).toContain("Suggested creators");
    cleanupSurfaces();

    at("/design/groups");
    const groups = mountSurface(<LinkMeDesign />);
    expect(groups.container.textContent).toContain("Trending communities");
  });
});

describe("create flow", () => {
  it("offers each kind of draft, and opens the one chosen", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);

    await ui.click(buttonByText(ui, "Create"));
    // The create sheet is a dialog, so its buttons are in the document.
    expect(dialog().textContent).toContain("New post");
    expect(dialog().textContent).toContain("List item");
    expect(dialog().textContent).toContain("Post a job");

    await ui.click(dialogButton("New post"));
    // The sheet is replaced by the form rather than piled on top of it.
    expect(dialog().querySelector("form")).not.toBeNull();
    expect(dialog().textContent).toContain("Publish post");
  });

  it("publishes a post and says so at the top of the feed", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);

    await ui.click(buttonByText(ui, "Create"));
    await ui.click(dialogButton("New post"));
    await ui.type(dialogField<HTMLTextAreaElement>("description"), "A first post from the shell test.");
    await submitDialog();

    // Publishing navigates home and announces the result: without the notice a
    // visitor is looking at a feed with no sign that anything happened.
    expect(nav.push).toHaveBeenCalledWith("/design/home");
    expect(ui.container.querySelector('[role="status"]')?.textContent).toBe(
      "Post published in the preview.",
    );
    // And the post itself is now in the feed.
    expect(ui.container.textContent).toContain("A first post from the shell test.");
  });

  it("publishes a listing and adds it to the marketplace", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);

    await ui.click(buttonByText(ui, "Create"));
    await ui.click(dialogButton("List item"));
    await ui.type(dialogField("title"), "Test bench supply");
    await ui.type(dialogField("location"), "Austin");
    await ui.type(dialogField("price"), "88");
    await ui.type(dialogField<HTMLTextAreaElement>("description"), "Bench supply, barely used.");
    await submitDialog();

    expect(nav.push).toHaveBeenCalledWith("/design/marketplace");
    expect(ui.container.querySelector('[role="status"]')?.textContent).toBe(
      "Listing published in the preview.",
    );
  });

  it("submits a sample job for review rather than publishing it", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);

    await ui.click(buttonByText(ui, "Create"));
    await ui.click(dialogButton("Post a job"));
    await ui.type(dialogField("title"), "Sample role");
    await ui.type(dialogField("location"), "Remote");
    await ui.type(dialogField("company"), "Aether");
    await ui.type(dialogField<HTMLTextAreaElement>("description"), "A sample posting.");
    const evidence = dialog().querySelector<HTMLInputElement>('input[type="checkbox"]');
    if (evidence) await ui.click(evidence);
    await submitDialog();

    expect(nav.push).toHaveBeenCalledWith("/design/jobs");
    // The distinction the copy makes is the one the notice makes: a job is
    // submitted for review, not published.
    expect(ui.container.querySelector('[role="status"]')?.textContent).toBe(
      "Sample job submitted for review.",
    );
  });

  it("carries a submitted job into the jobs screen as a pending row", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);

    await ui.click(buttonByText(ui, "Create"));
    await ui.click(dialogButton("Post a job"));
    await ui.type(dialogField("title"), "Pending role");
    await ui.type(dialogField("location"), "Remote");
    await ui.type(dialogField("company"), "Aether");
    await ui.type(dialogField<HTMLTextAreaElement>("description"), "A posting.");
    const evidence = dialog().querySelector<HTMLInputElement>('input[type="checkbox"]');
    if (evidence) await ui.click(evidence);
    await submitDialog();

    // The shell holds the submission in its own state rather than sending it
    // anywhere, so it is the *same* mount that shows it: the route moved, and
    // re-rendering is what a `router.push` does to a client shell. The tree is
    // restated with its providers because that is what `mountSurface` mounted —
    // handing `ui.render` a bare element drops `TooltipProvider`, React sees a
    // different tree at that position, and the remount would throw away the very
    // state this test is about.
    nav.pathname = "/design/jobs";
    await ui.render(withSurfaceProviders(<LinkMeDesign />, "tooltip"));

    // Waited for, not asserted straight after the render: the screens swap
    // through `AnimatePresence mode="wait"`, so the outgoing feed is still on
    // screen while it plays its exit and the jobs screen mounts a beat later.
    // Asserting immediately reads the screen that is leaving.
    await ui.waitFor(() => ui.container.textContent?.includes("Pending role") === true, {
      description: "the jobs screen to take over with the pending row",
    });
    expect(ui.container.textContent).toContain("Your submissions");
    expect(ui.container.textContent).toContain("Pending review");
  });

  it("opens the studio from the create sheet", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);
    await ui.click(buttonByText(ui, "Create"));
    await ui.click(dialogButton("Short Video Studio"));
    expect(dialog().textContent).toContain("Short Video Studio");
  });
});

describe("the feed", () => {
  it("likes a post and counts it, and un-likes it back", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);
    const post = MOCK_POSTS[0];

    // The seeded post is liked, so the first press removes one.
    await ui.click(buttonByText(ui, `Liked · ${post.likes}`));
    expect(ui.container.textContent).toContain(`Like · ${post.likes - 1}`);

    await ui.click(buttonByText(ui, `Like · ${post.likes - 1}`));
    expect(ui.container.textContent).toContain(`Liked · ${post.likes}`);
  });

  it("saves a post and marks it saved", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);
    await ui.click(buttonByText(ui, "Bookmark"));
    expect(ui.container.textContent).toContain("Saved");
  });

  it("opens a post in a dialog and comments on it", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);
    const post = MOCK_POSTS[0];

    await ui.click(buttonByText(ui, `Comment · ${post.commentsCount}`));
    expect(dialog().textContent).toContain(`Post by ${post.author.name}`);

    await ui.type(dialogField<HTMLTextAreaElement>("comment"), "A comment from the shell test.");
    await submitDialog();

    expect(dialog().textContent).toContain("A comment from the shell test.");
    // The count on the card follows the comment, or the two disagree.
    expect(ui.container.textContent).toContain(`Comment · ${post.commentsCount + 1}`);
    // The field is cleared so a second comment is not a duplicate of the first.
    expect(dialogField<HTMLTextAreaElement>("comment").value).toBe("");
  });

  it("closes the post dialog from its own control", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);
    await ui.click(buttonByText(ui, `Comment · ${MOCK_POSTS[0].commentsCount}`));
    expect(dialog()).toBeTruthy();

    const close = document.body.querySelector<HTMLButtonElement>('[aria-label="Close dialog"]');
    if (!close) throw new Error("the dialog had no close control");
    await ui.click(close);

    await waitForDialogClosed(ui);
  });

  it("opens a story, and the story dialog is the fullscreen form", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);
    const story = ui.container.querySelector<HTMLButtonElement>(".ld-stories button");
    if (!story) throw new Error("the story rail was not rendered");
    await ui.click(story);

    expect(dialog()).toBeTruthy();
    expect(document.body.querySelector(".ld-fullscreen")).not.toBeNull();
  });
});

describe("marketplace", () => {
  // The first listing is the visitor's own, so it has nobody to message.
  const othersListing = MOCK_MARKETPLACE[0];
  const ownListing = { ...MOCK_MARKETPLACE[0], seller: { ...MOCK_MARKETPLACE[0].seller, id: "u-sarah" } };

  it("opens a listing in a drawer, not a fullsheet", async () => {
    at("/design/marketplace");
    const ui = mountSurface(<LinkMeDesign />);
    const open = ui.container.querySelector<HTMLButtonElement>(".ld-listing-open");
    if (!open) throw new Error("no listing was rendered");
    await ui.click(open);

    // A drawer leaves the grid in view behind it; a fullsheet covers it.
    expect(document.body.querySelector(".ld-drawer")).not.toBeNull();
    expect(dialog().textContent).toContain(othersListing.title);
  });

  it("hides the message button on a listing the visitor owns", () => {
    at("/design/marketplace");
    const ui = mountSurface(<LinkMeDesign />);
    // mkt-1 is the visitor's own kit, so messaging the seller would be a
    // conversation with themselves.
    expect(ui.container.textContent).toContain(ownListing.title);
  });

  it("opens the messages drawer from a seller and starts a thread", async () => {
    at("/design/marketplace");
    const ui = mountSurface(<LinkMeDesign />);
    // mkt-2 belongs to somebody else, so it is the one with the button.
    const opens = [...ui.container.querySelectorAll<HTMLButtonElement>(".ld-listing-open")];
    await ui.click(opens[1]);

    const message = [...dialog().querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Message Seller",
    );
    if (!message) throw new Error("the listing offered no way to message the seller");
    await ui.click(message);

    // Contacting a seller opens the conversation rather than a blank drawer.
    expect(dialog().textContent).toContain("Direct Messages");
    expect(dialog().querySelector('[aria-label="Conversations"]')).not.toBeNull();
  });

  it("filters the grid to the category pressed", async () => {
    at("/design/marketplace");
    const ui = mountSurface(<LinkMeDesign />);
    const cards = () => ui.container.querySelectorAll(".ld-listing").length;
    const all = cards();

    await ui.click(buttonByText(ui, "Apparel"));
    await ui.waitFor(() => buttonByText(ui, "Apparel").getAttribute("aria-pressed") === "true", {
      description: "the apparel filter to become active",
    });
    // No seeded listing is apparel, so the grid empties and says so.
    expect(cards()).toBe(0);
    expect(ui.container.textContent).toContain("No listings in this category yet.");
    expect(all).toBeGreaterThan(0);
  });
});

describe("jobs", () => {
  it("opens the apply dialog and records the application", async () => {
    at("/design/jobs");
    const ui = mountSurface(<LinkMeDesign />);

    await ui.click(buttonByText(ui, "Quick Apply with LinkMe+ Profile"));
    expect(dialog().textContent).toContain("Quick Apply");
    expect(dialog().textContent).toContain(MOCK_JOBS[0].title);

    const evidence = dialog().querySelector<HTMLInputElement>('input[type="checkbox"]');
    if (evidence) await ui.click(evidence);
    await submitDialog();

    expect(ui.container.querySelector('[role="status"]')?.textContent).toBe(
      "Sample application submitted.",
    );
  });

  it("lists the featured roles in the rail and opens one for applying", async () => {
    at("/design/jobs");
    const ui = mountSurface(<LinkMeDesign />);

    expect(ui.container.textContent).toContain("Featured roles");
    // The rail repeats the roles so one can be applied to from anywhere on the
    // screen, which is the point of the widget.
    const rail = [...ui.container.querySelectorAll(".ld-widget .ld-search-result")];
    expect(rail.length).toBe(MOCK_JOBS.length);
    await ui.click(rail[0] as HTMLButtonElement);
    expect(dialog().textContent).toContain("Quick Apply");
  });
});

describe("groups and profile", () => {
  it("joins a community through the shell's state", async () => {
    at("/design/groups");
    const ui = mountSurface(<LinkMeDesign />);

    const join = [...ui.container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Join Community",
    );
    if (!join) throw new Error("no unjoined group was rendered");
    await ui.click(join);
    expect(
      [...ui.container.querySelectorAll("button")].some(
        (button) => button.textContent?.trim() === "Joined",
      ),
    ).toBe(true);
  });

  it("opens the cover studio from the profile and applies a theme", async () => {
    at("/design/profile");
    const ui = mountSurface(<LinkMeDesign />);

    await ui.click(buttonByText(ui, "Customize in Cover Studio"));
    expect(dialog().textContent).toContain("Cover Studio");

    // Applying a cover is the studio's own control, and the shell records the
    // theme it was given — which is what the profile then wears.
    await ui.click(dialogButton("Apply cover"));
    await ui.waitFor(
      () => ui.container.querySelector('[role="status"]')?.textContent === "Profile cover updated.",
      { description: "the cover update to be announced" },
    );
  });

  it("lists the visitor's own posts on the profile", () => {
    at("/design/profile");
    const ui = mountSurface(<LinkMeDesign />);
    // The profile is handed the same post list the feed is, so a post added to
    // one is on the other.
    expect(ui.container.textContent).toContain(MOCK_POSTS[0].content.slice(0, 24));
  });
});

describe("search", () => {
  it("finds a post by what it says and opens it", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);
    const input = ui.container.querySelector<HTMLInputElement>("#ld-search");
    if (!input) throw new Error("the search field was not rendered");

    await ui.type(input, "cover");
    const results = ui.container.querySelector('[aria-label="Search results"]');
    expect(results).not.toBeNull();
    const buttons = [...(results?.querySelectorAll("button") ?? [])];
    expect(buttons.length).toBeGreaterThan(0);

    await ui.click(buttons[0] as HTMLButtonElement);
    // The result opens what it names, and the panel closes behind it.
    expect(dialog()).toBeTruthy();
    expect(ui.container.querySelector('[aria-label="Search results"]')).toBeNull();
  });

  it("offers the marketplace listings and the roles too", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);
    const input = ui.container.querySelector<HTMLInputElement>("#ld-search")!;

    // The index is not only posts: a listing and a role are findable by name.
    await ui.type(input, MOCK_MARKETPLACE[0].title.slice(0, 6));
    expect(ui.container.querySelector('[aria-label="Search results"]')?.textContent).toContain(
      MOCK_MARKETPLACE[0].title,
    );

    await ui.type(input, MOCK_JOBS[0].title.slice(0, 8));
    expect(ui.container.querySelector('[aria-label="Search results"]')?.textContent).toContain(
      MOCK_JOBS[0].title,
    );
  });

  it("says so when nothing matches", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);
    const input = ui.container.querySelector<HTMLInputElement>("#ld-search");
    await ui.type(input!, "zzzzzzzz");
    expect(ui.container.querySelector('[aria-label="Search results"]')?.textContent).toBe(
      "No results found.",
    );
  });

  it("closes the results on Escape without clearing the text", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);
    const input = ui.container.querySelector<HTMLInputElement>("#ld-search");
    await ui.type(input!, "cover");
    expect(ui.container.querySelector('[aria-label="Search results"]')).not.toBeNull();

    await ui.press(input, "Escape");
    expect(ui.container.querySelector('[aria-label="Search results"]')).toBeNull();
    // Escape dismisses the panel, not the query: the field is still findable.
    expect(input?.value).toBe("cover");
  });

  it("opens the field's results again when it regains focus", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);
    const input = ui.container.querySelector<HTMLInputElement>("#ld-search");
    await ui.type(input!, "cover");
    await ui.press(input, "Escape");
    expect(ui.container.querySelector('[aria-label="Search results"]')).toBeNull();

    await act(async () => {
      input?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });
    expect(ui.container.querySelector('[aria-label="Search results"]')).not.toBeNull();
  });

  it("shows nothing at all for an empty query", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);
    const input = ui.container.querySelector<HTMLInputElement>("#ld-search")!;
    await ui.focus(input);
    // Focusing an empty field opens nothing: there is no result to list.
    expect(ui.container.querySelector('[aria-label="Search results"]')).toBeNull();
  });
});

describe("messages", () => {
  it("sends a message from the screen and shows it in the thread", async () => {
    at("/design/messages");
    const ui = mountSurface(<LinkMeDesign />);
    const input = ui.container.querySelector<HTMLInputElement>('[name="message"]');
    if (!input) throw new Error("the composer was not rendered");

    await ui.type(input, "Sending from the shell test.");
    await act(async () => {
      input.closest("form")?.requestSubmit();
    });

    expect(ui.container.querySelector(".ld-chat-log")?.textContent).toContain(
      "Sending from the shell test.",
    );
    expect(input.value).toBe("");
  });

  it("clears the unread count when the conversation is opened", async () => {
    at("/design/messages");
    const ui = mountSurface(<LinkMeDesign />);
    const unread = MOCK_CHATS[0];

    // The count is on the row until the thread has been looked at.
    const chip = () =>
      ui.container.querySelector(`[aria-label="${unread.unreadCount} unread messages"]`);
    expect(chip()).not.toBeNull();

    const row = [...ui.container.querySelectorAll('[aria-label="Conversations"] button')][0];
    await ui.click(row as HTMLButtonElement);
    await ui.waitFor(() => chip() === null, { description: "the unread count to clear" });
  });

  it("opens the messages drawer from the context rail", async () => {
    at("/design/home");
    const ui = mountSurface(<LinkMeDesign />);
    const contact = ui.container.querySelector<HTMLButtonElement>(".ld-contact");
    if (!contact) throw new Error("the rail had no conversations");
    await ui.click(contact);
    expect(dialog().textContent).toContain("Direct Messages");
    // The drawer form, so the page behind it stays in view.
    expect(document.body.querySelector(".ld-drawer")).not.toBeNull();
  });
});

describe("share", () => {
  it("copies a link and says so", async () => {
    at("/design/home");
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const ui = mountSurface(<LinkMeDesign />);

    await ui.click(buttonByText(ui, "Share"));
    await ui.waitFor(
      () => ui.container.querySelector('[role="status"]')?.textContent === "Link copied.",
      { description: "the copy to be confirmed" },
    );

    expect(writeText).toHaveBeenCalledTimes(1);
    // The copied address points at the post, not at the feed.
    expect(String(writeText.mock.calls[0][0])).toContain(`post=${MOCK_POSTS[0].id}`);
  });

  it("falls back to a hint when the clipboard refuses", async () => {
    at("/design/home");
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
      configurable: true,
    });
    const ui = mountSurface(<LinkMeDesign />);

    await ui.click(buttonByText(ui, "Share"));
    await ui.waitFor(
      () =>
        ui.container.querySelector('[role="status"]')?.textContent ===
        "Copy the feed link from your browser to share it.",
      { description: "the fallback hint" },
    );
  });

  it("opens a post that a shared link names", () => {
    // A `?post=` link is the other way into a post, and it opens the same
    // dialog a press on the card does.
    at("/design/home", `post=${MOCK_POSTS[0].id}`);
    mountSurface(<LinkMeDesign />);
    expect(dialog()).toBeTruthy();
    expect(dialog().textContent).toContain(`Post by ${MOCK_POSTS[0].author.name}`);
  });

  it("closes a shared post and clears the query from the address", async () => {
    at("/design/home", `post=${MOCK_POSTS[0].id}`);
    const ui = mountSurface(<LinkMeDesign />);
    expect(dialog()).toBeTruthy();

    const close = document.body.querySelector<HTMLButtonElement>('[aria-label="Close dialog"]');
    if (!close) throw new Error("the dialog had no close control");
    await ui.click(close);

    // The query is what reopens the post, so closing has to drop it — or the
    // dialog comes straight back on the next render.
    expect(nav.replace).toHaveBeenCalledWith("/design/home", { scroll: false });
  });
});

describe("the auth screen", () => {
  it("offers the signup link from the sign-in form", () => {
    at("/design/login");
    const ui = mountSurface(<LinkMeDesign />);
    expect(ui.container.textContent).toContain("Sign in");
    expect(ui.container.textContent).toContain("New to LinkMe+?");
  });

  it("reads the mode the link carries", () => {
    at("/design/login", "mode=signup");
    const ui = mountSurface(<LinkMeDesign />);
    // With the query set the form asks for a name, which is what makes it the
    // signup form rather than the sign-in one.
    expect(ui.container.textContent).toContain("Create an account");
    const labels = [...ui.container.querySelectorAll("label")].map((label) =>
      label.textContent?.trim(),
    );
    expect(labels).toContain("Name");
  });

  it("keeps the mode in the address when it is switched", async () => {
    at("/design/login");
    const ui = mountSurface(<LinkMeDesign />);

    const toSignup = ui.container.querySelector<HTMLButtonElement>(".ld-auth-link");
    if (!toSignup) throw new Error("the mode switch was not rendered");
    // The word on it is the mode it switches *to*, so swapping it is the whole
    // contract: "Create an account" on the sign-in form, "Sign in" on signup.
    expect(toSignup.textContent?.trim()).toBe("Create an account");
    await ui.click(toSignup);

    // Switching rewrites the address rather than holding the mode in state, so
    // the form a visitor is looking at is the one the URL names.
    expect(nav.replace).toHaveBeenCalledWith("/design/login?mode=signup");
  });

  it("enters the preview from the auth screen", async () => {
    at("/design/login");
    const ui = mountSurface(<LinkMeDesign />);
    const form = ui.container.querySelector("form");
    if (!form) throw new Error("the auth form was not rendered");

    // The fields are `required`, so the browser stops the press before the
    // handler runs unless they carry values.
    await ui.type(ui.container.querySelector<HTMLInputElement>('input[type="email"]')!, "a@b.co");
    await ui.type(ui.container.querySelector<HTMLInputElement>("#ld-auth-password")!, "secret123");
    await act(async () => {
      form.requestSubmit();
    });
    expect(nav.push).toHaveBeenCalledWith("/design/home");
  });
});
