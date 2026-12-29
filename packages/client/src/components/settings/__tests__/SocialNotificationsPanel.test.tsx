/**
 * SocialNotificationsPanel — the thin front over the `notify` verb. Covers
 * the Phase-4 acceptance criteria: lists rules from the server-pushed
 * `social.rules` projection, every control previews its `notify …` command
 * on hover and issues it on commit, reorder issues `--above` / `--below`,
 * and the card requests the projection on mount when none is cached.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useStore } from "../../../store/index";
import { SocialNotificationsPanel } from "../SocialNotificationsPanel";
import type { SocialRuleProjection } from "@saxonberg/types";

const FRIENDS = "contacts:me:friends";
const TYPED = "~friends";

function rule(p: Partial<SocialRuleProjection>): SocialRuleProjection {
  return {
    groupRef: "everyone-else",
    label: "everyone-else",
    subject: "everyone-else",
    nameRendering: "name",
    boostInDense: false,
    onConnect: "silent",
    onDisconnect: "silent",
    onMessage: "silent",
    color: "neutral",
    reserved: true,
    ...p,
  };
}

function seed(rules: SocialRuleProjection[]): void {
  useStore.setState({ clientState: { "social.rules": { rules } } });
}

function renderPanel(handlers: {
  onSendCommand?: (t: string) => void;
  onCommandPreview?: (c: string | null) => void;
  onCommandClick?: (c: string) => void;
  onClose?: () => void;
}) {
  return render(
    <SocialNotificationsPanel
      onClose={handlers.onClose ?? (() => {})}
      onSendCommand={handlers.onSendCommand ?? (() => {})}
      onCommandPreview={handlers.onCommandPreview ?? (() => {})}
      onCommandClick={handlers.onCommandClick ?? (() => {})}
    />,
  );
}

describe("SocialNotificationsPanel", () => {
  beforeEach(() => {
    useStore.setState({ clientState: {} });
  });

  it("lists rules from the social.rules projection", () => {
    seed([
      rule({ groupRef: FRIENDS, label: "friends", subject: TYPED, reserved: false }),
      rule({}),
    ]);
    renderPanel({});
    expect(screen.getByTestId(`rule-${FRIENDS}`)).toBeTruthy();
    expect(screen.getByTestId("rule-everyone-else")).toBeTruthy();
    expect(screen.getByText("friends")).toBeTruthy();
  });

  it("a control previews its notify command on hover and issues it on commit", () => {
    seed([rule({ groupRef: FRIENDS, label: "friends", subject: TYPED, reserved: false })]);
    const onCommandPreview = vi.fn();
    const onCommandClick = vi.fn();
    renderPanel({ onCommandPreview, onCommandClick });

    const cmd = `notify set ${TYPED} --color teal`;
    const swatch = screen.getByTestId(cmd);
    fireEvent.mouseEnter(swatch);
    expect(onCommandPreview).toHaveBeenCalledWith(cmd);
    fireEvent.mouseLeave(swatch);
    expect(onCommandPreview).toHaveBeenCalledWith(null);
    fireEvent.click(swatch);
    expect(onCommandClick).toHaveBeenCalledWith(cmd);
  });

  it("a surface button issues notify set <ref> --message full", () => {
    seed([rule({ groupRef: FRIENDS, label: "friends", subject: TYPED, reserved: false })]);
    const onCommandClick = vi.fn();
    renderPanel({ onCommandClick });
    fireEvent.click(screen.getByTestId(`notify set ${TYPED} --message full`));
    expect(onCommandClick).toHaveBeenCalledWith(
      `notify set ${TYPED} --message full`,
    );
  });

  it("the boost toggle issues --boost / --no-boost", () => {
    seed([rule({ groupRef: FRIENDS, label: "friends", subject: TYPED, reserved: false })]);
    const onCommandClick = vi.fn();
    renderPanel({ onCommandClick });
    fireEvent.click(screen.getByTestId(`notify set ${TYPED} --boost`));
    expect(onCommandClick).toHaveBeenCalledWith(`notify set ${TYPED} --boost`);
    fireEvent.click(screen.getByTestId(`notify set ${TYPED} --no-boost`));
    expect(onCommandClick).toHaveBeenCalledWith(`notify set ${TYPED} --no-boost`);
  });

  it("reorder up issues --above the previous row", () => {
    seed([
      rule({ groupRef: FRIENDS, label: "friends", subject: TYPED, reserved: false }),
      rule({}), // everyone-else, second
    ]);
    const onCommandClick = vi.fn();
    renderPanel({ onCommandClick });
    // The up button on the everyone-else row anchors above friends.
    fireEvent.click(screen.getByTestId(`notify move everyone-else --above ${TYPED}`));
    expect(onCommandClick).toHaveBeenCalledWith(
      `notify move everyone-else --above ${TYPED}`,
    );
  });

  it("reorder down issues --below the next row", () => {
    seed([
      rule({ groupRef: FRIENDS, label: "friends", subject: TYPED, reserved: false }),
      rule({}),
    ]);
    const onCommandClick = vi.fn();
    renderPanel({ onCommandClick });
    fireEvent.click(
      screen.getByTestId(`notify move ${TYPED} --below everyone-else`),
    );
    expect(onCommandClick).toHaveBeenCalledWith(
      `notify move ${TYPED} --below everyone-else`,
    );
  });

  it("add issues a default-preserving notify create", () => {
    seed([rule({})]);
    const onCommandClick = vi.fn();
    renderPanel({ onCommandClick });
    fireEvent.change(screen.getByTestId("social-add-input"), {
      target: { value: "~fighter-guild" },
    });
    fireEvent.click(screen.getByTestId("social-add-button"));
    expect(onCommandClick).toHaveBeenCalledWith(
      "notify set ~fighter-guild --render name",
    );
  });

  it("the verbosity control issues a settings command", () => {
    seed([rule({})]);
    const onCommandClick = vi.fn();
    renderPanel({ onCommandClick });
    fireEvent.click(screen.getByTestId("settings set social.verbosity verbose"));
    expect(onCommandClick).toHaveBeenCalledWith(
      "settings set social.verbosity verbose",
    );
  });

  it("requests the projection on mount when none is cached", () => {
    // clientState empty (beforeEach) → no social.rules yet.
    const onSendCommand = vi.fn();
    renderPanel({ onSendCommand });
    expect(onSendCommand).toHaveBeenCalledWith("notify");
  });

  it("asks again at every open: what reaches you moves with no `notify` typed", () => {
    seed([rule({})]);
    const onSendCommand = vi.fn();
    renderPanel({ onSendCommand });
    expect(onSendCommand).toHaveBeenCalledWith("notify");
  });

  it("⭐ shows the other four groups, each control its command", () => {
    useStore.setState({
      clientState: {
        "social.rules": {
          rules: [rule({})],
          presenceFormat: "",
          reach: {
            game: [{ name: "bills", level: "toast" }, { name: "security", level: "toast", always: true }],
            apps: [{ name: "messages", level: "toast", forwarded: true }],
            feeds: [],
            log: "warn",
          },
        },
      },
    });
    const onCommandClick = vi.fn();
    renderPanel({ onCommandClick });
    expect(screen.queryByTestId("reach-Feeds")).toBeNull();
    // Security is not yours to turn down, so it has no control.
    expect(screen.getByTestId("reach-row-security").textContent).toContain("toast (always)");
    expect(screen.queryByTestId("notify level security quiet")).toBeNull();
    for (const command of ["notify level bills quiet", "notify level messages line", "notify forward messages off", "notify level log error"]) {
      fireEvent.click(screen.getByTestId(command));
      expect(onCommandClick).toHaveBeenLastCalledWith(command);
    }
  });
});
