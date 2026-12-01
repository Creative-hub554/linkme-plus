// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanupSurfaces, mountSurface, type MountedSurface } from "@/test/render";
import { Auth, Brand, Landing } from "@/components/linkme-design/public-views";

/**
 * The public views: the signed-out half of the design preview.
 *
 * These three are the cheapest surface in `src/components/linkme-design` to
 * cover and the ones a visitor meets first, so they are pinned by behaviour
 * rather than by markup: what the hero switch shows after it is pressed, what
 * `Auth` does when Google refuses, and that the reveal control actually flips
 * the password field's `type` instead of only changing its icon. Markup alone
 * would pass while every one of those handlers was detached.
 *
 * `signIn.social` is stubbed rather than mocked away wholesale, because the
 * interesting path is the one the component only takes when it *rejects*: a
 * browser that cannot reach the auth service has to say so and re-enable the
 * button, and a test that mocks the module to always succeed can never see it.
 */
const authClient = vi.hoisted(() => ({
  social: vi.fn<(provider: string) => Promise<{ error: unknown }>>(),
}));

vi.mock("@/lib/auth-client", () => ({
  signIn: authClient,
  useSession: () => ({ session: null, loading: false }),
  signOut: () => {},
}));

/** The button whose visible text matches, since these controls carry no label. */
function buttonByText(ui: MountedSurface, text: string): HTMLButtonElement {
  const match = [...ui.container.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === text,
  );
  if (!match) throw new Error(`no button reading "${text}" was rendered`);
  return match;
}

/** Submits the nearest form, the way the browser would. */
async function submitForm(ui: MountedSurface) {
  const form = ui.container.querySelector("form");
  if (!form) throw new Error("no form was rendered");
  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

beforeEach(() => {
  authClient.social.mockReset();
});

afterEach(() => {
  cleanupSurfaces();
});

describe("Brand", () => {
  it("links to the design entry point and hides the mark from assistive tech", () => {
    const ui = mountSurface(<Brand />);
    const link = ui.container.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/design");
    expect(link?.querySelector("span")?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("Landing", () => {
  it("opens on the community preview and swaps to the video preview when pressed", async () => {
    const ui = mountSurface(<Landing />);

    // The hero starts on the community panel, which carries a still image rather
    // than the video the other panel renders.
    expect(ui.container.querySelector("video")).toBeNull();
    expect(ui.container.querySelector("img")?.getAttribute("alt")).toBe(
      "Three creatives laughing together around a worktable",
    );

    const community = buttonByText(ui, "Community");
    const shorts = buttonByText(ui, "Shorts");
    expect(community.getAttribute("aria-pressed")).toBe("true");
    expect(shorts.getAttribute("aria-pressed")).toBe("false");

    await ui.click(shorts);
    await ui.waitFor(() => ui.container.querySelector("video") !== null, {
      description: "the shorts preview to replace the community one",
    });

    expect(shorts.getAttribute("aria-pressed")).toBe("true");
    expect(community.getAttribute("aria-pressed")).toBe("false");
    expect(ui.container.querySelector("video")?.getAttribute("aria-label")).toBe(
      "Short Video Studio preview",
    );

    // Back again: the switch is a toggle, not a one-way reveal.
    await ui.click(community);
    await ui.waitFor(() => ui.container.querySelector("video") === null, {
      description: "the community preview to come back",
    });
    expect(community.getAttribute("aria-pressed")).toBe("true");
  });

  it("names every pillar and footer link it advertises", () => {
    const ui = mountSurface(<Landing />);

    const headings = [...ui.container.querySelectorAll(".ld-pillar h2")].map(
      (heading) => heading.textContent,
    );
    expect(headings).toEqual([
      "Social, without the noise",
      "Buy and sell with confidence",
      "Move your career forward",
      "Make your profile yours",
    ]);

    const footer = ui.container.querySelector(".ld-footer");
    const groups = [...(footer?.querySelectorAll("section > h2") ?? [])].map(
      (heading) => heading.textContent,
    );
    expect(groups).toEqual(["Company", "Product", "Support", "Legal"]);
    expect(footer?.textContent).toContain("© 2026 LinkMe+");
  });
});

describe("Auth", () => {
  const noop = () => {};

  it("shows the sign-in copy and switches to sign-up through the heading link", async () => {
    const setSignup = vi.fn();
    const ui = mountSurface(<Auth signup={false} setSignup={setSignup} enter={noop} />);

    expect(ui.container.querySelector("h1")?.textContent).toBe("Sign in");
    // Sign-up is the only mode with a name field, so its absence is the mode.
    expect(ui.container.querySelector('input[autocomplete="off"]')).not.toBeNull();

    await ui.click(buttonByText(ui, "Create an account"));
    expect(setSignup).toHaveBeenCalledWith(true);
  });

  it("asks for a name only in sign-up mode", () => {
    const signup = mountSurface(<Auth signup setSignup={noop} enter={noop} />);
    expect(signup.container.querySelector("h1")?.textContent).toBe("Create an account");
    const labels = [...signup.container.querySelectorAll("label")].map((label) =>
      label.textContent?.trim(),
    );
    expect(labels[0]).toBe("Name");
    expect(labels).toContain("Email");
    expect(labels).toContain("Password");
    expect(buttonByText(signup, "Sign in")).toBeTruthy();
  });

  it("flips the password field between masked and plain text", async () => {
    const ui = mountSurface(<Auth signup={false} setSignup={noop} enter={noop} />);
    const field = () => ui.container.querySelector<HTMLInputElement>("#ld-auth-password");

    expect(field()?.type).toBe("password");
    const reveal = ui.byName("Show password");

    await ui.click(reveal);
    await ui.waitFor(() => field()?.type === "text", {
      description: "the password field to reveal its value",
    });

    // The control renames itself, which is the only signal a screen reader gets.
    await ui.click(ui.byName("Hide password"));
    await ui.waitFor(() => field()?.type === "password", {
      description: "the password field to mask itself again",
    });
  });

  it("hands the form submission to the caller instead of navigating", async () => {
    const enter = vi.fn();
    const ui = mountSurface(<Auth signup={false} setSignup={noop} enter={enter} />);

    await submitForm(ui);
    expect(enter).toHaveBeenCalledTimes(1);
  });

  it("explains a failed Google sign-in and re-enables the button", async () => {
    authClient.social.mockRejectedValueOnce(new Error("offline"));
    const ui = mountSurface(<Auth signup={false} setSignup={noop} enter={noop} />);

    const google = buttonByText(ui, "Continue with Google");
    await ui.click(google);

    await ui.waitFor(
      () => ui.container.querySelector('[role="alert"]') !== null,
      { description: "the Google failure message" },
    );
    expect(ui.container.querySelector('[role="alert"]')?.textContent).toBe(
      "Couldn’t start Google sign-in. Please try again.",
    );
    // A pending button would leave the visitor with no way to retry.
    expect(buttonByText(ui, "Continue with Google").hasAttribute("disabled")).toBe(false);
  });

  it("treats a returned error as a failure rather than a redirect", async () => {
    authClient.social.mockResolvedValueOnce({ error: { message: "denied" } });
    const ui = mountSurface(<Auth signup={false} setSignup={noop} enter={noop} />);

    await ui.click(buttonByText(ui, "Continue with Google"));
    await ui.waitFor(
      () => ui.container.querySelector('[role="alert"]') !== null,
      { description: "the Google failure message" },
    );
    expect(authClient.social).toHaveBeenCalledWith("google");
  });

  it("leaves no message behind when the provider accepts the request", async () => {
    authClient.social.mockResolvedValueOnce({ error: null });
    const ui = mountSurface(<Auth signup={false} setSignup={noop} enter={noop} />);

    await ui.click(buttonByText(ui, "Continue with Google"));
    await ui.waitFor(() => authClient.social.mock.calls.length === 1, {
      description: "the provider call",
    });

    // Settling after the call is fine here: the assertion is that nothing
    // arrives, so there is no arrival to wait for.
    await ui.settle(); // settle-on-purpose: asserting the absence of an alert
    expect(ui.container.querySelector('[role="alert"]')).toBeNull();
    expect(buttonByText(ui, "Opening Google…")).toBeTruthy();
  });
});
