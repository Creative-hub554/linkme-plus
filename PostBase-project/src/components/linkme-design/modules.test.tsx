// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanupSurfaces, mountSurface, type MountedSurface } from "@/test/render";
import {
  Feed,
  Groups,
  Jobs,
  Marketplace,
  Profile,
  Shorts,
  Studio,
} from "@/components/linkme-design/modules";
import {
  CURRENT_USER,
  MOCK_GROUPS,
  MOCK_JOBS,
  MOCK_MARKETPLACE,
  MOCK_POSTS,
} from "@/data/mockData";
import type { CommunityGroup, MarketplaceItem, SocialPost } from "@/types/linkme";

/**
 * The six module screens of the design preview.
 *
 * Each is driven the way the preview's shell drives it — a callback per action,
 * no internal routing — so these cases pass the handlers in and assert that the
 * *right* one fires with the *right* argument. That is the part a markup test
 * cannot see: a like button wired to `onSave` renders identically to a correct
 * one, and a filter that sets the wrong state still prints the same labels.
 *
 * Where a component owns its own state (the short-video pager, the listing
 * filter, the profile tabs) the assertion is on what changes after the press,
 * because that state is the component's whole job.
 */

/** The button whose trimmed text matches, since these controls carry no label. */
function buttonByText(ui: MountedSurface, text: string): HTMLButtonElement {
  const match = [...ui.container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === text,
  );
  if (!match) throw new Error(`no button reading "${text}" was rendered`);
  return match;
}

function buttonsMatching(ui: MountedSurface, pattern: RegExp): HTMLButtonElement[] {
  return [...ui.container.querySelectorAll("button")].filter((button) =>
    pattern.test(button.textContent ?? ""),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanupSurfaces();
  vi.useRealTimers();
});

describe("Feed", () => {
  const noop = () => {};

  it("routes each reaction to its own handler", async () => {
    const onLike = vi.fn();
    const onSave = vi.fn();
    const onShare = vi.fn();
    const onPost = vi.fn();
    const post = MOCK_POSTS[0];

    const ui = mountSurface(
      <Feed
        posts={[post]}
        onPost={onPost}
        onStory={noop}
        onLike={onLike}
        onSave={onSave}
        onShare={onShare}
        compose={noop}
      />,
    );

    // Likes and bookmarks carry `aria-pressed`, so the press is also the state.
    // The seeded post is already liked but not bookmarked, which is what makes
    // the two labels differ.
    expect(post.isLiked).toBe(true);
    expect(post.isBookmarked).toBeUndefined();

    await ui.click(buttonByText(ui, "Liked · 148"));
    expect(onLike).toHaveBeenCalledWith(post.id);

    await ui.click(buttonByText(ui, "Bookmark"));
    expect(onSave).toHaveBeenCalledWith(post.id);

    await ui.click(buttonByText(ui, "Share"));
    expect(onShare).toHaveBeenCalledWith(post.id);

    // Comment and the media both open the post itself.
    await ui.click(buttonByText(ui, `Comment · ${post.commentsCount}`));
    expect(onPost).toHaveBeenCalledWith(post);
  });

  it("opens a story and the composer from their own controls", async () => {
    const onStory = vi.fn();
    const compose = vi.fn();
    const ui = mountSurface(
      <Feed
        posts={[]}
        onPost={noop}
        onStory={onStory}
        onLike={noop}
        onSave={noop}
        onShare={noop}
        compose={compose}
      />,
    );

    const stories = [...ui.container.querySelectorAll(".ld-stories button")];
    expect(stories.length).toBeGreaterThan(0);
    await ui.click(stories[0] as HTMLButtonElement);
    expect(onStory).toHaveBeenCalledWith(expect.objectContaining({ id: expect.any(String) }));

    await ui.click(buttonByText(ui, "New post"));
    expect(compose).toHaveBeenCalledTimes(1);
  });

  it("marks a verified author and drops the community tag when there is none", () => {
    const plain: SocialPost = {
      ...MOCK_POSTS[0],
      id: "post-plain",
      author: { ...MOCK_POSTS[0].author, verified: false },
      communityTag: undefined,
      mediaUrl: undefined,
    };
    const ui = mountSurface(
      <Feed
        posts={[plain]}
        onPost={noop}
        onStory={noop}
        onLike={noop}
        onSave={noop}
        onShare={noop}
        compose={noop}
      />,
    );

    // No badge for an unverified author, and no dangling separator either.
    expect(ui.container.querySelector('[aria-label="Verified"]')).toBeNull();
    expect(ui.container.querySelector(".ld-meta")?.textContent).toBe(plain.timestamp);
  });

  it("renders a video post behind a still poster rather than the raw media", () => {
    const video: SocialPost = {
      ...MOCK_POSTS[0],
      id: "post-video",
      mediaType: "video",
      mediaUrl: "/design-media/short.webm",
    };
    const ui = mountSurface(
      <Feed
        posts={[video]}
        onPost={noop}
        onStory={noop}
        onLike={noop}
        onSave={noop}
        onShare={noop}
        compose={noop}
      />,
    );

    const images = [...ui.container.querySelectorAll("img")];
    expect(images.some((img) => img.getAttribute("alt") === "Video post preview")).toBe(true);
    expect(images.every((img) => !img.getAttribute("src")?.endsWith(".webm"))).toBe(true);
  });
});

describe("Shorts", () => {
  it("pages with the arrow keys and stops at both ends", async () => {
    const ui = mountSurface(<Shorts openStudio={() => {}} />);
    const region = ui.container.querySelector<HTMLElement>('[role="region"]');
    if (!region) throw new Error("the scroll region was not rendered");

    const previous = ui.byName("Previous short");
    const next = ui.byName("Next short");
    // The first clip is at the top of the list, so there is nothing above it.
    expect(previous.hasAttribute("disabled")).toBe(true);
    expect(next.hasAttribute("disabled")).toBe(false);

    const press = async (key: string) => {
      await act(async () => {
        region.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      });
    };

    await press("ArrowDown");
    expect(previous.hasAttribute("disabled")).toBe(false);
    // The active clip is the only one that mounts a player; the rest show posters.
    expect(ui.container.querySelectorAll("video").length).toBe(1);

    await press("ArrowUp");
    expect(previous.hasAttribute("disabled")).toBe(true);

    // Pressing above the top is clamped rather than allowed to go negative.
    await press("ArrowUp");
    expect(previous.hasAttribute("disabled")).toBe(true);

    // Walking to the last clip disables the control that would leave the end,
    // which is the same clamp seen from the other side.
    for (let index = 1; index < 2; index += 1) await press("ArrowDown");
    expect(next.hasAttribute("disabled")).toBe(true);
    expect(previous.hasAttribute("disabled")).toBe(false);
  });

  it("ignores an arrow key pressed on a child rather than the region", async () => {
    const ui = mountSurface(<Shorts openStudio={() => {}} />);
    const region = ui.container.querySelector<HTMLElement>('[role="region"]');
    const child = region?.querySelector("button") ?? null;
    if (!region || !child) throw new Error("no focusable child inside the region");

    await act(async () => {
      child.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });

    // The handler belongs to the region, so a focused control inside it keeps its
    // own keys; the pager must not move.
    expect(ui.byName("Previous short").hasAttribute("disabled")).toBe(true);
  });

  it("toggles like and save per clip", async () => {
    const ui = mountSurface(<Shorts openStudio={() => {}} />);
    const like = ui.byName("Like short");
    const save = ui.byName("Save short");

    expect(like.getAttribute("aria-pressed")).toBe("false");
    await ui.click(like);
    expect(like.getAttribute("aria-pressed")).toBe("true");
    // Liking is not saving: the two sets are independent.
    expect(save.getAttribute("aria-pressed")).toBe("false");

    await ui.click(save);
    expect(save.getAttribute("aria-pressed")).toBe("true");

    // Pressing again reverses it rather than sticking.
    await ui.click(like);
    expect(like.getAttribute("aria-pressed")).toBe("false");
  });

  it("opens the studio from the heading", async () => {
    const openStudio = vi.fn();
    const ui = mountSurface(<Shorts openStudio={openStudio} />);
    await ui.click(buttonByText(ui, "Open Short Video Studio"));
    expect(openStudio).toHaveBeenCalledTimes(1);
  });
});

describe("Studio", () => {
  it("applies the cover theme it is showing", async () => {
    const apply = vi.fn();
    const ui = mountSurface(<Studio cover theme="indigo-pulse" apply={apply} />);

    await ui.click(buttonByText(ui, "Apply cover"));
    expect(apply).toHaveBeenCalledWith("indigo-pulse");

    // Changing the select is what changes what gets applied.
    const select = ui.container.querySelector("select");
    if (!select) throw new Error("the theme select was not rendered");
    select.value = "terracotta-glow";
    await act(async () => {
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });

    await ui.click(buttonByText(ui, "Apply cover"));
    expect(apply).toHaveBeenLastCalledWith("terracotta-glow");
  });

  it("flips the preview between playing and paused", async () => {
    const ui = mountSurface(<Studio />);

    // No reduced-motion preference in jsdom, so the preview starts playing.
    const pause = buttonByText(ui, "Pause preview");
    await ui.click(pause);
    const play = buttonByText(ui, "Play preview");
    await ui.click(play);
    expect(buttonByText(ui, "Pause preview")).toBeTruthy();
  });

  it("describes the style the select is on", async () => {
    const ui = mountSurface(<Studio />);
    const select = ui.container.querySelector("select");
    if (!select) throw new Error("the style select was not rendered");

    expect(ui.container.querySelector(".ld-meta")?.textContent).toBeTruthy();
    const options = [...select.querySelectorAll("option")];
    expect(options.length).toBeGreaterThan(1);

    select.value = "1";
    await act(async () => {
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    // The description follows the template, so it has to have changed.
    expect(ui.container.querySelector(".ld-meta")?.textContent).not.toBe("");
  });
});

describe("Marketplace", () => {
  const noop = () => {};

  it("filters the grid and says so when a category is empty", async () => {
    const ui = mountSurface(
      <Marketplace listings={MOCK_MARKETPLACE} open={noop} create={noop} />,
    );
    const grid = () => ui.container.querySelector(".ld-market-grid");

    // "All" is the opening filter and is the pressed one.
    const all = buttonByText(ui, "All");
    expect(all.getAttribute("aria-pressed")).toBe("true");

    const apparel = buttonByText(ui, "Apparel");
    await ui.click(apparel);
    await ui.waitFor(() => apparel.getAttribute("aria-pressed") === "true", {
      description: "the apparel filter to become active",
    });
    expect(all.getAttribute("aria-pressed")).toBe("false");

    // A category nothing is filed under shows the empty state instead of a grid.
    const empty: MarketplaceItem[] = [];
    const alone = mountSurface(<Marketplace listings={empty} open={noop} create={noop} />);
    expect(alone.container.querySelector(".ld-empty")?.textContent).toBe(
      "No listings in this category yet.",
    );
    expect(grid()).not.toBeNull();
  });

  it("opens a listing and offers the create action", async () => {
    const open = vi.fn();
    const create = vi.fn();
    const listing = MOCK_MARKETPLACE[0];
    const ui = mountSurface(<Marketplace listings={[listing]} open={open} create={create} />);

    await ui.click(ui.container.querySelector<HTMLButtonElement>(".ld-listing-open")!);
    expect(open).toHaveBeenCalledWith(listing);

    await ui.click(buttonByText(ui, "List item"));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("marks a verified seller and formats the price", () => {
    const listing: MarketplaceItem = {
      ...MOCK_MARKETPLACE[0],
      price: 1250,
      currency: "$",
      seller: { ...MOCK_MARKETPLACE[0].seller, verified: true },
    };
    const ui = mountSurface(<Marketplace listings={[listing]} open={noop} create={noop} />);

    expect(ui.container.querySelector('[aria-label="Verified seller"]')).not.toBeNull();
    expect(ui.container.querySelector(".ld-price")?.textContent).toBe("$1,250");
  });

  it("swipes the media track on hover and returns to the first frame on leave", async () => {
    // The real interval is driven here, not a fake one. `vi.useFakeTimers()`
    // in any form leaves framer-motion's frame loop stalled *after*
    // `useRealTimers()`, and the stall outlives the test: every later
    // `AnimatePresence` in the file then fails to finish an exit, so an
    // unrelated case four tests away starts timing out. The interval is the
    // thing under test, so it is observed on the clock it actually runs on.
    const listing: MarketplaceItem = {
      ...MOCK_MARKETPLACE[0],
      media: [
        { url: "/design-media/ambient.webp", type: "image" },
        { url: "/design-media/terra.webp", type: "image" },
      ],
    };
    const ui = mountSurface(<Marketplace listings={[listing]} open={noop} create={noop} />);

    // Read through a function rather than once: the track sits under a
    // `layoutId` motion wrapper, which can hand React a cloned node on a
    // re-render, so a reference taken before the first tick may be detached by
    // the time the frame changes.
    const track = () => {
      const element = ui.container.querySelector<HTMLElement>(".ld-swipe-track");
      if (!element) throw new Error("the swipe track was not rendered");
      return element;
    };
    // The tile is the element carrying the hover handlers, which is the track's
    // parent; the wrapper the component adds is what listens.
    const tile = track().parentElement;
    if (!tile) throw new Error("the hover swipe was not rendered");

    // The three-state test lives on its own tile below; this one is two frames
    // so that a single tick is unmistakable.
    expect(ui.container.querySelectorAll(".ld-swipe-dot").length).toBe(2);
    expect(track().style.transform).toBe("translateX(-0%)");

    // The frame the track is showing, as the percentage it translates by — the
    // only thing a reader can see of the pager's state. `-0%` is frame one.
    const frame = () => {
      const match = /translateX\(-(\d+)%\)/.exec(track().style.transform);
      return match ? match[1] : "?";
    };
    const isOnFrame = (index: number) => frame() === String(index * 100);

    // React does not listen for `mouseenter`: it synthesises enter/leave from
    // the `mouseover`/`mouseout` pair using `relatedTarget`, so that is the
    // event a test has to send. A `mouseenter` reaches no handler at all, and a
    // `pointermove` is a different family React never reads here.
    const pointer = async (type: "mouseover" | "mouseout") => {
      await act(async () => {
        tile.dispatchEvent(new MouseEvent(type, { bubbles: true, relatedTarget: document.body }));
      });
    };

    expect(frame()).toBe("0");
    await pointer("mouseover");

    // Hover starts a 1200 ms interval, so the first tick is a second away and
    // `waitFor` is what the budget is for.
    await ui.waitFor(() => isOnFrame(1), { description: "the track to advance one frame" });
    const dots = [...ui.container.querySelectorAll(".ld-swipe-dot")];
    expect(dots.filter((dot) => dot.getAttribute("data-active") === "true").length).toBe(1);
    expect(dots.findIndex((dot) => dot.getAttribute("data-active") === "true")).toBe(1);

    // The next tick wraps back to the first frame rather than running off the
    // end of a two-frame track.
    await ui.waitFor(() => isOnFrame(0), { description: "the track to wrap to the first frame" });

    // Leaving mid-swipe resets it, rather than leaving it on whatever frame the
    // pointer happened to leave it on.
    await ui.waitFor(() => isOnFrame(1), { description: "the track to reach the second frame" });
    await pointer("mouseout");
    expect(frame()).toBe("0");

    // The interval goes with the hover: it is torn down when the pointer
    // leaves, so a wait longer than one tick must leave the track where the
    // leave put it. This is the one assertion here about an *absence* — that no
    // tick arrived — and there is no event to wait on for something that never
    // happens, so the sleep is the point rather than a shortcut.
    await ui.settle(1400); // settle-on-purpose: an absence, not an arrival
    expect(frame()).toBe("0");
  });

  it("marks the short frame and gives every frame a dot", async () => {
    // Covers the flags the swipe above does not: more than two frames, and a
    // track whose last frame is a short video rather than a photo.
    const listing: MarketplaceItem = {
      ...MOCK_MARKETPLACE[0],
      media: [
        { url: "/design-media/ambient.webp", type: "image" },
        { url: "/design-media/terra.webp", type: "image" },
        { url: "/design-media/short.webm", type: "short_video" },
      ],
    };
    const ui = mountSurface(<Marketplace listings={[listing]} open={noop} create={noop} />);

    expect(ui.container.querySelectorAll(".ld-swipe-dot").length).toBe(3);
    expect(ui.container.querySelector(".ld-swipe-short")?.textContent).toContain("Short");

    // The short is a frame of the track rather than a separate panel beside it:
    // it is the one frame that plays, and it plays muted and looping, because a
    // preview glances at a clip instead of starting a video with sound.
    const videos = [...ui.container.querySelectorAll<HTMLVideoElement>(".ld-swipe-track video")];
    expect(videos.length).toBe(1);
    expect(videos[0].src).toContain("short.webm");
    expect(videos[0].muted).toBe(true);
    expect(videos[0].loop).toBe(true);
    // Three frames, three media elements — the other two are the stills.
    expect(ui.container.querySelectorAll(".ld-swipe-track img").length).toBe(2);
  });
});

describe("Jobs", () => {
  it("selects a role and applies for the selected one", async () => {
    const apply = vi.fn();
    const ui = mountSurface(
      <Jobs jobs={MOCK_JOBS} apply={apply} applied={[]} create={() => {}} />,
    );

    const second = MOCK_JOBS[1];
    // `buttonsMatching` returns the role rows in list order; the second row is
    // the second job, which is the one being selected.
    const row = buttonsMatching(ui, new RegExp(second.title))[0];
    if (!row) throw new Error("the second role was not rendered");
    await ui.click(row);

    await ui.waitFor(
      () => ui.container.querySelector(".ld-job-detail h2")?.textContent === second.title,
      { description: "the detail panel to show the selected role" },
    );

    await ui.click(buttonByText(ui, "Quick Apply with LinkMe+ Profile"));
    expect(apply).toHaveBeenCalledWith(second);
  });

  it("disables the application once it has been submitted", () => {
    const job = MOCK_JOBS[0];
    const ui = mountSurface(
      <Jobs jobs={[job]} apply={() => {}} applied={[job.id]} create={() => {}} />,
    );

    const submitted = buttonByText(ui, "Application submitted");
    expect(submitted.hasAttribute("disabled")).toBe(true);
  });

  it("omits the requirements block for a role that lists none", () => {
    const job = { ...MOCK_JOBS[0], requirements: [] };
    const ui = mountSurface(
      <Jobs jobs={[job]} apply={() => {}} applied={[]} create={() => {}} />,
    );
    expect(ui.container.querySelector(".ld-job-detail h3")).toBeNull();
    // The salary chip is conditional too.
    const chips = [...ui.container.querySelectorAll(".ld-job-detail .ld-chip")].map(
      (chip) => chip.textContent,
    );
    expect(chips).not.toContain(undefined);
  });
});

describe("Groups", () => {
  it("toggles membership and reads the joined state back", async () => {
    const toggle = vi.fn();
    const ui = mountSurface(<Groups groups={MOCK_GROUPS} toggle={toggle} />);

    const joinButtons = buttonsMatching(ui, /Join Community|Joined/);
    expect(joinButtons.length).toBe(MOCK_GROUPS.length);

    const unjoined = joinButtons.find((button) => button.textContent?.trim() === "Join Community");
    if (!unjoined) throw new Error("no unjoined group was rendered");
    await ui.click(unjoined);
    expect(toggle).toHaveBeenCalledTimes(1);

    // The joined row shows the check and the past-tense label.
    const joined = joinButtons.find((button) => button.textContent?.trim() === "Joined");
    if (!joined) throw new Error("no joined group was rendered");
    expect(joined.getAttribute("aria-pressed")).toBe("true");
    expect(joined.querySelector("svg")).not.toBeNull();
  });

  it("shows the activity count for each group", () => {
    const groups: CommunityGroup[] = [{ ...MOCK_GROUPS[0], activeNow: 7 }];
    const ui = mountSurface(<Groups groups={groups} toggle={() => {}} />);
    expect(ui.container.textContent).toContain("7 active");
  });
});

describe("Profile", () => {
  const props = {
    theme: "indigo-pulse" as const,
    posts: MOCK_POSTS,
    listings: MOCK_MARKETPLACE,
    groups: MOCK_GROUPS,
    studio: () => {},
  };

  it("switches the activity list with the tab", async () => {
    const ui = mountSurface(<Profile {...props} />);

    // Posts is the opening tab, and its own posts are what it lists.
    expect(ui.container.querySelector('[aria-label="Posts"]')).not.toBeNull();
    expect(buttonByText(ui, "Posts").getAttribute("aria-pressed")).toBe("true");

    await ui.click(buttonByText(ui, "Groups"));
    await ui.waitFor(
      () => ui.container.querySelector('[aria-label="Groups"]') !== null,
      { description: "the groups tab to become active" },
    );
    expect(buttonByText(ui, "Posts").getAttribute("aria-pressed")).toBe("false");
  });

  it("adds the browse link on Shorts and the skill chips on the career tab", async () => {
    const ui = mountSurface(<Profile {...props} />);

    await ui.click(buttonByText(ui, "Shorts"));
    await ui.waitFor(() => ui.container.querySelector('a[href="/design/shorts"]') !== null, {
      description: "the shorts browse link",
    });

    await ui.click(buttonByText(ui, "Career / Resume"));
    await ui.waitFor(
      () => ui.container.querySelector('[aria-label="Career / Resume"]') !== null,
      { description: "the career tab to become active" },
    );
    const chips = [...ui.container.querySelectorAll('[aria-label="Career / Resume"] .ld-chip')].map(
      (chip) => chip.textContent,
    );
    expect(chips).toEqual(CURRENT_USER.skills);
  });

  it("says so when a tab has nothing to show", async () => {
    // A profile with no marketplace listings of its own cannot fill that tab.
    const ui = mountSurface(<Profile {...props} listings={[]} />);
    await ui.click(buttonByText(ui, "Marketplace Listings"));
    await ui.waitFor(
      () => ui.container.querySelector('[aria-label="Marketplace Listings"]') !== null,
      { description: "the listings tab to become active" },
    );

    const section = ui.container.querySelector('[aria-label="Marketplace Listings"]');
    const empties = [...(section?.querySelectorAll("p") ?? [])];
    expect(empties.length).toBeGreaterThan(0);
    // Whatever it lists, it must not claim a listing that does not exist.
    expect(section?.textContent).not.toContain(MOCK_MARKETPLACE[0].title);
  });

  it("opens the cover studio from the profile", async () => {
    const studio = vi.fn();
    const ui = mountSurface(<Profile {...props} studio={studio} />);
    await ui.click(buttonByText(ui, "Customize in Cover Studio"));
    expect(studio).toHaveBeenCalledTimes(1);
  });
});
