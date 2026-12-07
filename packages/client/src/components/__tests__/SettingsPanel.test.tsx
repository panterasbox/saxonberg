import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SettingsPanel } from "../settings/SettingsPanel";
import { useStore } from "../../store";

/**
 * SettingsPanel — the first summoned-card consumer. Every control sends a
 * REAL command (command-bus primacy); notifications degrade gracefully
 * when the backend is absent.
 */
describe("SettingsPanel", () => {
  it("degrades the notifications section when the backend is absent", () => {
    render(<SettingsPanel onSendCommand={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText(/coming soon/i)).toBeTruthy();
  });

  it("renders notification categories when the backend is present", () => {
    render(
      <SettingsPanel
        onSendCommand={vi.fn()}
        onClose={vi.fn()}
        notificationsAvailable
      />,
    );
    expect(screen.queryByText(/coming soon/i)).toBeNull();
  });

  it("a quick-setting select sends the real settings command", () => {
    const onSendCommand = vi.fn();
    render(<SettingsPanel onSendCommand={onSendCommand} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Reaction intensity"), {
      target: { value: "vivid" },
    });
    expect(onSendCommand).toHaveBeenCalledWith(
      "settings set social.react.intensity vivid",
    );
  });

  it("the settings mini-form sends settings set", () => {
    const onSendCommand = vi.fn();
    render(<SettingsPanel onSendCommand={onSendCommand} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("setting key"), {
      target: { value: "workspace.home" },
    });
    fireEvent.change(screen.getByLabelText("setting value"), {
      target: { value: "/home/me" },
    });
    fireEvent.click(screen.getAllByText("set")[0]!);
    expect(onSendCommand).toHaveBeenCalledWith(
      "settings set workspace.home /home/me",
    );
  });

  it("the variables mini-form sends var set", () => {
    const onSendCommand = vi.fn();
    render(<SettingsPanel onSendCommand={onSendCommand} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("variable name"), {
      target: { value: "spot" },
    });
    fireEvent.change(screen.getByLabelText("variable value"), {
      target: { value: "/obj/Tavern" },
    });
    // The second "set" button belongs to the variables form.
    fireEvent.click(screen.getAllByText("set")[1]!);
    expect(onSendCommand).toHaveBeenCalledWith("var set spot /obj/Tavern");
  });

  describe("the three links (broadcast D10)", () => {
    beforeEach(() => {
      useStore.setState({ clientState: {} });
    });

    it("shows Link YouTube, Link Twitch and Link Kick to every account", () => {
      render(<SettingsPanel onSendCommand={vi.fn()} onClose={vi.fn()} />);
      const youtube = screen.getByTestId("link-youtube");
      const twitch = screen.getByTestId("link-twitch");
      const kick = screen.getByTestId("link-kick");
      expect(youtube.textContent).toBe("Link YouTube");
      expect(twitch.textContent).toBe("Link Twitch");
      expect(kick.textContent).toBe("Link Kick");
      expect(youtube.getAttribute("href")).toMatch(/\/auth\/google\/youtube$/);
      expect(twitch.getAttribute("href")).toMatch(/\/auth\/twitch\/link$/);
      expect(kick.getAttribute("href")).toMatch(/\/auth\/kick\/link$/);
    });

    it("for a streamer, Link Twitch also asks for the follower read", () => {
      useStore.setState({ clientState: { "stream.state": { phase: "offline" } } });
      render(<SettingsPanel onSendCommand={vi.fn()} onClose={vi.fn()} />);
      expect(screen.getByTestId("link-twitch").getAttribute("href")).toMatch(
        /\/auth\/twitch\/link\?scope=moderator:read:followers$/,
      );
      expect(screen.getByTestId("link-youtube").getAttribute("href")).toMatch(/\/auth\/google\/youtube$/);
    });
  });

  it("the close button calls onClose", () => {
    const onClose = vi.fn();
    render(<SettingsPanel onSendCommand={vi.fn()} onClose={onClose} />);
    fireEvent.click(screen.getByLabelText("Close settings"));
    expect(onClose).toHaveBeenCalled();
  });
});
