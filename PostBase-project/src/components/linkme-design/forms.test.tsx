// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanupSurfaces, mountSurface, type MountedSurface } from "@/test/render";
import { CreateForm, Messages, type Draft } from "@/components/linkme-design/forms";
import { MOCK_CHATS } from "@/data/mockData";

/**
 * The two forms the design preview owns: the conversation panel and the
 * create-a-thing form.
 *
 * Both are the point at which a visitor's input turns into a callback, so the
 * tests are about the shape of what leaves them — the `Draft` the shell turns
 * into a post, a listing or a job, and the message it turns into a chat entry.
 * A field that is read but never sent, or sent under the wrong name, renders
 * exactly like a correct one.
 */

/** Every control inside the surface the label names. */
function field(ui: MountedSurface, name: string): HTMLInputElement {
  const element = ui.container.querySelector<HTMLInputElement>(`[name="${name}"]`);
  if (!element) throw new Error(`no field named "${name}" was rendered`);
  return element;
}

/**
 * Presses the form's own submit button.
 *
 * `requestSubmit()` rather than a `dispatchEvent`, for two reasons. It runs the
 * browser's own checks first, so a field marked `required` stops the press
 * exactly as it would for a visitor. And it fires the event from the document
 * down to the form, which is what React's own `submit` listener needs to see —
 * a bare `dispatchEvent` reaches no handler at all and looks like a component
 * that silently ignores its button. Both halves run inside `act`, because the
 * handler's state update is what renders the error.
 */
async function pressSubmit(ui: MountedSurface) {
  const form = ui.container.querySelector("form");
  if (!form) throw new Error("the form was not rendered");
  await act(async () => {
    form.requestSubmit();
  });
}

afterEach(() => {
  cleanupSurfaces();
});

describe("Messages", () => {
  const thread = MOCK_CHATS[0];

  it("opens on the selected conversation and switches with the list", async () => {
    const select = vi.fn();
    const ui = mountSurface(
      <Messages threads={MOCK_CHATS} selected={thread.id} select={select} send={() => {}} />,
    );

    const list = ui.container.querySelector('[aria-label="Conversations"]');
    expect(list).not.toBeNull();
    // The open thread is marked in the list, not only in the panel.
    const pressed = [...ui.container.querySelectorAll<HTMLButtonElement>('[aria-label="Conversations"] button')].filter(
      (button) => button.getAttribute("aria-pressed") === "true",
    );
    expect(pressed.length).toBe(1);

    const other = [...ui.container.querySelectorAll<HTMLButtonElement>('[aria-label="Conversations"] button')].find(
      (button) => button.getAttribute("aria-pressed") === "false",
    );
    if (!other) throw new Error("only one conversation was rendered");
    await ui.click(other);
    expect(select).toHaveBeenCalledTimes(1);
  });

  it("says which conversation is open, by the name in it", () => {
    const ui = mountSurface(
      <Messages threads={MOCK_CHATS} selected={thread.id} select={() => {}} send={() => {}} />,
    );
    // The panel is named after the person, so a screen reader announces who is
    // being written to rather than "conversation".
    expect(
      ui.container.querySelector(`[aria-label="Conversation with ${thread.participant.name}"]`),
    ).not.toBeNull();
    expect(ui.container.querySelector(".ld-chat-log")?.getAttribute("role")).toBe("log");
  });

  it("hands a typed message to the sender and clears the field", async () => {
    const send = vi.fn();
    const ui = mountSurface(
      <Messages threads={MOCK_CHATS} selected={thread.id} select={() => {}} send={send} />,
    );
    const input = ui.container.querySelector<HTMLInputElement>('[name="message"]');
    const form = ui.container.querySelector("form");
    if (!input || !form) throw new Error("the composer was not rendered");

    await ui.type(input, "  Sounds good — shipping Friday.  ");
    await pressSubmit(ui);

    // Trimmed: whitespace is not a message, and the shell stores what it is
    // given, so the field is the last place it can be cleaned up.
    expect(send).toHaveBeenCalledWith(thread.id, "Sounds good — shipping Friday.");
    expect(input.value).toBe("");
  });

  it("refuses a message that is only whitespace", async () => {
    const send = vi.fn();
    const ui = mountSurface(
      <Messages threads={MOCK_CHATS} selected={thread.id} select={() => {}} send={send} />,
    );
    const input = ui.container.querySelector<HTMLInputElement>('[name="message"]');
    const form = ui.container.querySelector("form");
    if (!input || !form) throw new Error("the composer was not rendered");

    await ui.type(input, "   ");
    await pressSubmit(ui);
    expect(send).not.toHaveBeenCalled();
  });

  it("says so when a conversation has nothing in it yet", () => {
    const empty = {
      ...thread,
      id: "chat-empty",
      lastMessage: "",
      messages: [],
      unreadCount: 0,
    };
    const ui = mountSurface(
      <Messages threads={[empty]} selected={empty.id} select={() => {}} send={() => {}} />,
    );
    expect(ui.container.querySelector(".ld-chat-log")?.textContent).toBe("No messages yet.");
    // A blank thread says how to start rather than showing an empty line.
    expect(ui.container.textContent).toContain("Start a conversation");
  });

  it("counts the unread messages on the row", () => {
    const unread = { ...thread, unreadCount: 4 };
    const ui = mountSurface(
      <Messages threads={[unread]} selected={unread.id} select={() => {}} send={() => {}} />,
    );
    const chip = ui.container.querySelector('[aria-label="4 unread messages"]');
    expect(chip?.textContent).toBe("4");
  });

  it("drops the page heading in its compact form", () => {
    const full = mountSurface(
      <Messages threads={MOCK_CHATS} selected={thread.id} select={() => {}} send={() => {}} />,
    );
    expect(full.container.querySelector("h1")?.textContent).toBe("Messages");
    cleanupSurfaces();

    const compact = mountSurface(
      <Messages threads={MOCK_CHATS} selected={thread.id} select={() => {}} send={() => {}} compact />,
    );
    // The drawer already has a title of its own, so a second one would be two
    // headings for one panel.
    expect(compact.container.querySelector("h1")).toBeNull();
    // And the composer gets its own id, since the page's may also be mounted.
    expect(compact.container.querySelector('[name="message"]')?.getAttribute("id")).toBe(
      "ld-quick-message",
    );
  });

  it("marks the sender of each bubble for a reader who cannot see the side", () => {
    // The seeded conversations hold only what the other person said, so the
    // visitor's own side is built here rather than assumed — and it is the half
    // that needs the hidden label, because its side of the column is the only
    // thing telling a sighted reader it is theirs.
    const mixed = {
      ...thread,
      messages: [
        ...thread.messages,
        { id: "m-mine", senderId: "u-sarah", text: "Thank you!", timestamp: "10:16 AM" },
      ],
    };
    const ui = mountSurface(
      <Messages threads={[mixed]} selected={mixed.id} select={() => {}} send={() => {}} />,
    );

    const bubbles = [...ui.container.querySelectorAll(".ld-chat-log .ld-bubble")];
    expect(bubbles.length).toBe(3);
    // Every bubble names who said it, so the text is never unattributed.
    for (const bubble of bubbles) {
      expect(bubble.querySelector(".sr-only")?.textContent).toMatch(/^(You|[^:]+):/);
    }
    // The other person's carries their name, the visitor's says "You".
    expect(bubbles[0].querySelector(".sr-only")?.textContent?.trim()).toBe(
      `${thread.participant.name}:`,
    );
    expect(bubbles[2].querySelector(".sr-only")?.textContent?.trim()).toBe("You:");
    // And only the visitor's is on the far side of the log.
    expect(bubbles[0].classList.contains("ld-mine")).toBe(false);
    expect(bubbles[2].classList.contains("ld-mine")).toBe(true);
    expect(ui.container.querySelectorAll(".ld-chat-log .ld-mine").length).toBe(1);
  });
});

describe("CreateForm", () => {
  it("sends a post as its content, with nothing else attached", async () => {
    const submit = vi.fn<(draft: Draft) => void>();
    const ui = mountSurface(<CreateForm kind="post" submit={submit} />);

    // A post has no title, no location and no price: only the body.
    expect(ui.container.querySelector('[name="title"]')).toBeNull();
    expect(ui.container.querySelector('[name="price"]')).toBeNull();
    expect(ui.container.querySelector("textarea")?.getAttribute("name")).toBe("description");

    await ui.type(field(ui, "description"), "A new cover, finally shipped.");
    await pressSubmit(ui);

    expect(submit).toHaveBeenCalledWith({
      kind: "post",
      content: "A new cover, finally shipped.",
    });
  });

  it("sends a listing with a number for its price and the chosen category", async () => {
    const submit = vi.fn<(draft: Draft) => void>();
    const ui = mountSurface(<CreateForm kind="listing" submit={submit} />);

    await ui.type(field(ui, "title"), "Walnut monitor stand");
    await ui.type(field(ui, "location"), "Austin, Texas");
    // The price arrives from a text field, so the form is what turns it back
    // into the number the shell stores and formats.
    await ui.type(field(ui, "price"), "129.5");
    const category = ui.container.querySelector<HTMLSelectElement>('[name="category"]')!;
    category.value = "Workspace";
    const condition = ui.container.querySelector<HTMLSelectElement>('[name="condition"]')!;
    condition.value = "Like New";
    await ui.type(field(ui, "description"), "Solid walnut, adjustable height.");

    await pressSubmit(ui);

    expect(submit).toHaveBeenCalledWith({
      kind: "listing",
      title: "Walnut monitor stand",
      location: "Austin, Texas",
      price: 129.5,
      category: "Workspace",
      condition: "Like New",
      description: "Solid walnut, adjustable height.",
    });
  });

  it("sends a job with its company and work model", async () => {
    const submit = vi.fn<(draft: Draft) => void>();
    const ui = mountSurface(<CreateForm kind="job" submit={submit} />);

    await ui.type(field(ui, "title"), "Design Engineer");
    await ui.type(field(ui, "location"), "Remote (Global)");
    await ui.type(field(ui, "company"), "Aether Commerce");
    await ui.type(field(ui, "salary"), "$180K - $200K");
    const work = ui.container.querySelector<HTMLSelectElement>('[name="work"]')!;
    work.value = "Hybrid";
    await ui.type(field(ui, "description"), "Own the component library.");
    // The job form marks its sample-evidence checkbox `required`, so leaving it
    // unticked stops the press at the browser's own check and the handler never
    // runs. A visitor has to tick it, so the test does too.
    const evidence = ui.container.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    await ui.click(evidence);

    await pressSubmit(ui);

    expect(submit).toHaveBeenCalledWith({
      kind: "job",
      title: "Design Engineer",
      location: "Remote (Global)",
      company: "Aether Commerce",
      salaryRange: "$180K - $200K",
      workModel: "Hybrid",
      description: "Own the component library.",
    });
  });

  it("names the missing fields instead of sending a draft", async () => {
    const submit = vi.fn<(draft: Draft) => void>();
    const ui = mountSurface(<CreateForm kind="listing" submit={submit} />);

    // Whitespace, not emptiness. A blank field is caught by the browser's own
    // `required` check before the form is ever asked; a field holding only
    // spaces satisfies that check and trims to nothing, which is exactly the
    // case the form's own guard exists for.
    await ui.type(field(ui, "title"), "   ");
    await ui.type(field(ui, "location"), "   ");
    await ui.type(field(ui, "price"), "0");
    await ui.type(field(ui, "description"), "Something.");
    await pressSubmit(ui);

    expect(submit).not.toHaveBeenCalled();
    expect(ui.container.querySelector('[role="alert"]')?.textContent).toBe(
      "Complete the required fields.",
    );
  });

  it("requires a company for a job but not for a listing", async () => {
    // A listing has no company field at all, so it cannot be held to one.
    const submitListing = vi.fn<(draft: Draft) => void>();
    const listing = mountSurface(<CreateForm kind="listing" submit={submitListing} />);
    expect(listing.container.querySelector('[name="company"]')).toBeNull();
    await listing.type(field(listing, "title"), "Desk");
    await listing.type(field(listing, "location"), "Austin");
    await listing.type(field(listing, "price"), "40");
    await listing.type(field(listing, "description"), "A desk.");
    await pressSubmit(listing);
    expect(submitListing).toHaveBeenCalledTimes(1);
    cleanupSurfaces();

    // A job is, and the guard is what says so: every other field is filled, so
    // the press gets past the browser and only the company is missing by the
    // time the form reads its values.
    const submitJob = vi.fn<(draft: Draft) => void>();
    const job = mountSurface(<CreateForm kind="job" submit={submitJob} />);
    await job.type(field(job, "title"), "Engineer");
    await job.type(field(job, "location"), "Remote");
    await job.type(field(job, "company"), "   ");
    await job.type(field(job, "description"), "Build things.");
    const evidence = job.container.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    await job.click(evidence);
    await pressSubmit(job);

    expect(submitJob).not.toHaveBeenCalled();
    expect(job.container.querySelector('[role="alert"]')?.textContent).toBe(
      "Complete the required fields.",
    );
  });

  it("labels its button after the thing it publishes", () => {
    const post = mountSurface(<CreateForm kind="post" submit={() => {}} />);
    expect(post.container.textContent).toContain("Publish post");
    cleanupSurfaces();
    const listing = mountSurface(<CreateForm kind="listing" submit={() => {}} />);
    expect(listing.container.textContent).toContain("Publish listing");
    cleanupSurfaces();
    const job = mountSurface(<CreateForm kind="job" submit={() => {}} />);
    // A job is not published: it is a sample submitted for review, and the
    // button says so rather than promising a live posting.
    expect(job.container.textContent).toContain("Submit for review");
  });
});
