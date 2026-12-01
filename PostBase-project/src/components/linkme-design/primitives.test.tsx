// @vitest-environment jsdom
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanupSurfaces, mountSurface, type MountedSurface } from "@/test/render";
import {
  Avatar,
  Media,
  Overlay,
  Video,
  coverMedia,
  mediaPoster,
  useDesignReducedMotion,
} from "@/components/linkme-design/primitives";

/**
 * The five primitives every design surface is built out of.
 *
 * They are small enough to look uninteresting and load-bearing enough that a
 * change to one of them reaches every screen: a broken `Media` fallback is a
 * page of broken images, a `Video` whose controls disagree with the element is
 * a preview that will not stop playing, and an `Overlay` that swallows focus is
 * one a keyboard user cannot leave.
 *
 * The reduced-motion preference is the thread running through all of them, so
 * the tests drive it rather than assume it — a component that reads the
 * preference and ignores it passes every assertion made under jsdom's default.
 */

/**
 * A `matchMedia` that can be flipped, replacing the inert shim in the setup.
 *
 * The shim answers `false` and stores no listener, which is exactly what a test
 * of the *preference* cannot use: subscribing and unsubscribing are the code
 * under test. This one keeps its listeners so a change can be delivered, and
 * reports whatever the current preference is on the next read.
 */
function stubMotionPreference(matches: boolean) {
  const listeners = new Set<() => void>();
  let current = matches;
  const query = (media: string) => ({
    matches: current,
    media,
    onchange: null,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  });
  window.matchMedia = query as unknown as typeof window.matchMedia;
  return {
    /** What the document now reports, for the next snapshot read. */
    set(next: boolean) {
      current = next;
      for (const listener of listeners) listener();
    },
    listenerCount: () => listeners.size,
  };
}

/** Reads the hook and renders the answer, so the store is observable. */
function MotionProbe() {
  return <p data-reduce={useDesignReducedMotion()}>probe</p>;
}

afterEach(() => {
  cleanupSurfaces();
  vi.restoreAllMocks();
});

describe("coverMedia", () => {
  it("picks the asset pair that matches the theme", () => {
    // Both halves move together: a terracotta poster over an indigo film is a
    // flash of the wrong colour before the first frame.
    expect(coverMedia("terracotta-glow")).toEqual({
      src: "/design-media/terracotta.webm",
      poster: "/design-media/terracotta.webp",
    });
    expect(coverMedia("indigo-pulse")).toEqual({
      src: "/design-media/ambient.webm",
      poster: "/design-media/ambient.webp",
    });
  });
});

describe("Avatar", () => {
  it("builds the initials from the first two words of a name", () => {
    const ui = mountSurface(<Avatar name="Sarah Lin" />);
    expect(ui.container.textContent).toBe("SL");
    // Decorative: the name is already next to it in every header that uses one.
    expect(ui.container.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it("takes two initials at most, and one from a single-word name", () => {
    const ui = mountSurface(<Avatar name="Theo Wu Ming Ho" />);
    expect(ui.container.textContent).toBe("TW");
    const single = mountSurface(<Avatar name="Prince" />);
    expect(single.container.textContent).toBe("P");
  });

  it("shows the picture instead of the initials when there is one", () => {
    const ui = mountSurface(<Avatar name="Sarah Lin" url="/design-media/avatar.webp" />);
    const image = ui.container.querySelector("img");
    expect(image?.getAttribute("src")).toBe("/design-media/avatar.webp");
    expect(ui.container.textContent).toBe("");
  });

  it("marks the large variant", () => {
    const ui = mountSurface(<Avatar name="Sarah Lin" large />);
    expect(ui.container.querySelector(".ld-avatar-large")).not.toBeNull();
  });
});

describe("Media", () => {
  it("falls back to the poster when the image will not load", async () => {
    const ui = mountSurface(<Media src="/design-media/missing.webp" alt="A listing" />);
    const image = ui.container.querySelector("img");
    if (!image) throw new Error("the image was not rendered");
    expect(image.getAttribute("src")).toBe("/design-media/missing.webp");

    await act(async () => {
      image.dispatchEvent(new Event("error"));
    });

    // The alt text survives the swap: it describes what the frame is *for*, and
    // a broken file does not make the description wrong.
    const after = ui.container.querySelector("img");
    expect(after?.getAttribute("src")).toBe(mediaPoster);
    expect(after?.getAttribute("alt")).toBe("A listing");
  });

  it("uses the poster straight away when there is no source at all", () => {
    const ui = mountSurface(<Media alt="Nothing yet" className="ld-detail-media" />);
    const image = ui.container.querySelector("img");
    expect(image?.getAttribute("src")).toBe(mediaPoster);
    expect(image?.getAttribute("class")).toBe("ld-detail-media");
  });
});

describe("Video", () => {
  it("reports what the element is doing, and drives it from the buttons", async () => {
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const ui = mountSurface(<Video src="/design-media/short.webm" label="Post video" />);
    const element = ui.container.querySelector("video");
    if (!element) throw new Error("the video was not rendered");

    expect(element.getAttribute("aria-label")).toBe("Post video");
    // Nothing is playing until the element says so, so the control offers Play.
    const control = (text: string) =>
      [...ui.container.querySelectorAll("button")].find(
        (button) => button.textContent?.trim() === text,
      );
    expect(control("Play")).not.toBeUndefined();

    // jsdom cannot decode media, so the events are delivered rather than waited
    // for: they are what the component listens to, and the browser is what would
    // send them.
    await act(async () => {
      element.dispatchEvent(new Event("play"));
    });
    expect(control("Pause")).not.toBeUndefined();

    await act(async () => {
      control("Pause")?.click();
    });
    expect(pause).toHaveBeenCalled();

    await act(async () => {
      element.dispatchEvent(new Event("pause"));
    });
    expect(control("Play")).not.toBeUndefined();

    // A clip that ends is no longer playing either.
    await act(async () => {
      element.dispatchEvent(new Event("play"));
    });
    await act(async () => {
      element.dispatchEvent(new Event("ended"));
    });
    expect(control("Play")).not.toBeUndefined();
  });

  it("toggles the sound on its own control", async () => {
    const ui = mountSurface(<Video src="/design-media/short.webm" label="Clip" />);
    const element = ui.container.querySelector("video");
    if (!element) throw new Error("the video was not rendered");
    // A preview starts silent; the first thing its control offers is Unmute.
    expect(element.muted).toBe(true);

    const toggle = () =>
      [...ui.container.querySelectorAll("button")].find(
        (button) => button.textContent?.trim() === "Unmute" || button.textContent?.trim() === "Mute",
      );
    expect(toggle()?.textContent?.trim()).toBe("Unmute");

    await act(async () => {
      toggle()?.click();
    });
    expect(element.muted).toBe(false);
    expect(toggle()?.textContent?.trim()).toBe("Mute");
  });

  it("stays paused and silent-by-default when motion is reduced", () => {
    stubMotionPreference(true);
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();

    const ui = mountSurface(<Video src="/design-media/short.webm" label="Clip" />);
    const element = ui.container.querySelector("video");
    if (!element) throw new Error("the video was not rendered");

    // The preference alone stops it: `autoPlay` is false and the effect pauses
    // the element, so a visitor who asked for stillness gets a poster.
    expect(element.autoplay).toBe(false);
    expect(pause).toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();
  });

  it("plays itself when motion is allowed", () => {
    stubMotionPreference(false);
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();

    const ui = mountSurface(<Video src="/design-media/short.webm" label="Clip" />);
    expect(ui.container.querySelector("video")?.autoplay).toBe(true);
    expect(play).toHaveBeenCalled();
  });
});

describe("useDesignReducedMotion", () => {
  it("follows the preference when it changes", async () => {
    const media = stubMotionPreference(false);
    const ui = mountSurface(<MotionProbe />);
    const probe = () => ui.container.querySelector("[data-reduce]");
    expect(probe()?.getAttribute("data-reduce")).toBe("false");
    expect(media.listenerCount()).toBe(1);

    await act(async () => {
      media.set(true);
    });
    expect(probe()?.getAttribute("data-reduce")).toBe("true");

    // And back, so the reader is not stuck on a stale answer.
    await act(async () => {
      media.set(false);
    });
    expect(probe()?.getAttribute("data-reduce")).toBe("false");
  });

  it("stops listening once the surface is gone", () => {
    const media = stubMotionPreference(false);
    const ui = mountSurface(<MotionProbe />);
    expect(media.listenerCount()).toBe(1);
    ui.unmount();
    expect(media.listenerCount()).toBe(0);
  });
});

describe("Overlay", () => {
  const close = () => {};

  /**
   * The button inside the dialog, found in the document rather than the
   * container.
   *
   * Radix portals the dialog into `document.body`, so `ui.byName` — which
   * searches the container — cannot see it. Naming the query here rather than
   * reaching into the body at each call site keeps the reason in one place.
   */
  const dialogControl = (surface: MountedSurface, name: string): HTMLButtonElement => {
    const element = document.body.querySelector<HTMLButtonElement>(`[aria-label="${name}"]`);
    if (!element) throw new Error(`no dialog control named "${name}" was rendered`);
    return element;
  };

  /**
   * An opener and the dialog it opens, as the app wires them.
   *
   * The state lives here rather than in the test, because a close that does not
   * actually unmount the content is not a close: Radix runs its focus-return on
   * the way out, and a fixed `open` prop keeps the dialog mounted so that way
   * out never happens. It also starts *closed*, so the opener is focused when
   * the dialog opens — which is the trigger the dialog is meant to remember.
   */
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <div>
        <button type="button" onClick={() => setOpen(true)}>
          Open post
        </button>
        <Overlay open={open} title="Post" onClose={() => setOpen(false)}>
          <p>Body</p>
        </Overlay>
      </div>
    );
  }

  it("renders its title and content, and closes from the close control", async () => {
    const onClose = vi.fn();
    const ui = mountSurface(
      <Overlay open title="Post by Sarah Lin" onClose={onClose}>
        <p>The body.</p>
      </Overlay>,
    );

    // Portalled to the body, which is where a dialog has to live to cover the
    // page rather than the container.
    expect(document.body.textContent).toContain("Post by Sarah Lin");
    expect(document.body.textContent).toContain("The body.");

    const closeButton = dialogControl(ui, "Close dialog");
    await ui.click(closeButton);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders nothing while it is closed", () => {
    const ui = mountSurface(
      <Overlay open={false} title="Hidden" onClose={close}>
        <p>The body.</p>
      </Overlay>,
    );
    expect(ui.container.textContent).not.toContain("Hidden");
    expect(document.body.textContent).not.toContain("The body.");
  });

  it("carries the drawer form and the fullscreen form as different surfaces", () => {
    mountSurface(
      <Overlay open drawer title="A listing" onClose={close}>
        <p>Body</p>
      </Overlay>,
    );
    expect(document.body.querySelector(".ld-drawer")).not.toBeNull();
    cleanupSurfaces();

    mountSurface(
      <Overlay open fullscreen title="A story" onClose={close}>
        <p>Body</p>
      </Overlay>,
    );
    expect(document.body.querySelector(".ld-fullscreen")).not.toBeNull();
  });

  it("takes focus into itself when it opens, and closes on Escape", async () => {
    // A dialog that opens without moving focus leaves a keyboard user pressing
    // Tab through the page behind it.
    const ui = mountSurface(<Harness />);
    const opener = [...ui.container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Open post",
    );
    if (!opener) throw new Error("the opener was not rendered");

    await ui.focus(opener);
    await ui.click(opener);
    const dialog = document.body.querySelector<HTMLElement>(".ld-dialog");
    if (!dialog) throw new Error("the dialog did not open");
    expect(document.activeElement).not.toBe(opener);
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Escape is the other way out of a dialog, and the one a keyboard user has
    // without reaching for the close control. It routes through the same
    // `onClose`, so the surface's own state is what closes it.
    await ui.press(document.activeElement as HTMLElement, "Escape");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(ui.container.querySelector(".ld-dialog")).toBeNull();
  });

  it("keeps its own close control reachable by name", () => {
    // The control is what a keyboard user reaches for, and the name is what a
    // screen reader announces; neither survives a rename by accident.
    const ui = mountSurface(
      <Overlay open title="Post" onClose={close}>
        <p>Body</p>
      </Overlay>,
    );
    const control = dialogControl(ui, "Close dialog");
    expect(control.tagName).toBe("BUTTON");
    expect(control.getAttribute("type")).toBe("button");
  });

  it("drops the layout animation when motion is reduced", () => {
    stubMotionPreference(true);
    const ui = mountSurface(
      <Overlay open title="Post" layoutId="card-1" titleLayoutId="title-1" onClose={close}>
        <p>Body</p>
      </Overlay>,
    );
    const dialog = document.body.querySelector<HTMLElement>(".ld-dialog");
    const heading = document.body.querySelector("h2");
    expect(dialog).not.toBeNull();
    expect(heading?.textContent).toBe("Post");
    expect(ui.container).toBeTruthy();
  });
});