import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const bridge = vi.hoisted(() => ({
  platform: "linux",
  persistRead: async () => null,
  persistWrite: async () => true,
  closeWindow: vi.fn(),
  minimizeWindow: vi.fn(),
  toggleMaximizeWindow: vi.fn(),
  watchWindowMaximized: vi.fn(),
}));

vi.mock("../lib/bridge", () => bridge);

const setMaximized = (maximized: boolean) => {
  bridge.watchWindowMaximized.mockImplementation(async (onChange: (value: boolean) => void) => {
    onChange(maximized);
    return () => {};
  });
};

import { CaptionButtons } from "./CaptionButtons";
import { useSettings, WINDOW_BUTTONS } from "../stores/settings";
import { WindowControlSettings } from "../views/settings/WindowControlSettings";

describe("CaptionButtons", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSettings.setState({ showWindowControls: true, windowButtons: [...WINDOW_BUTTONS], windowControlSide: "right", windowControlStyle: "windows" });
    setMaximized(false);
  });

  afterEach(cleanup);

  it("removes the controls and restores the current window state when shown again", async () => {
    render(<CaptionButtons variant="compact" />);
    await act(async () => useSettings.getState().setValue("showWindowControls", false));
    expect(screen.queryAllByRole("button")).toHaveLength(0);

    setMaximized(true);
    await act(async () => useSettings.getState().setValue("showWindowControls", true));
    expect(await screen.findByRole("button", { name: "Restore" })).toBeTruthy();
    expect(screen.getAllByRole("button")).toHaveLength(3);
  });

  it("changes side and style by keyboard and restores all controls after hiding the last one", async () => {
    const user = userEvent.setup();
    const { container } = render(<>
      <CaptionButtons side="left" variant="compact" />
      <CaptionButtons side="right" variant="compact" />
      <WindowControlSettings />
    </>);
    const labels = () => Array.from(container.querySelectorAll("[data-caption-action]"), (button) => button.getAttribute("aria-label"));
    expect(labels()).toEqual(["Minimize", "Maximise", "Close"]);
    await user.click(screen.getByRole("radio", { name: "Windows" }));
    await user.keyboard("{ArrowRight}");
    await user.click(screen.getByRole("radio", { name: "Left" }));
    expect(container.querySelector('[data-caption-side="left"][data-caption-style="macos"]')).toBeTruthy();
    expect(labels()).toEqual(["Close", "Minimize", "Maximise"]);
    await user.click(screen.getByRole("checkbox", { name: "Maximise" }));
    expect(labels()).toEqual(["Close", "Minimize"]);
    const master = screen.getByRole("switch", { name: "Show window controls" });
    await user.click(master);
    expect(labels()).toEqual([]);
    await user.click(master);
    expect(labels()).toEqual(["Close", "Minimize"]);
    await user.click(screen.getByRole("checkbox", { name: "Minimize" }));
    expect(labels()).toEqual(["Close"]);
    await user.click(screen.getByRole("checkbox", { name: "Close" }));
    expect(labels()).toEqual([]);
    expect(master.getAttribute("aria-checked")).toBe("false");
    await user.click(screen.getByRole("button", { name: "Show all buttons" }));
    expect(labels()).toEqual(["Close", "Minimize", "Maximise"]);
  });

  it("renders Minimize, Maximize and Close buttons", () => {
    render(<CaptionButtons />);

    expect(screen.getByRole("button", { name: "Minimize" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Maximise" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    expect(screen.getAllByRole("button")).toHaveLength(3);
  });

  it("calls the matching bridge function on click", async () => {
    const user = userEvent.setup();
    render(<CaptionButtons />);

    await user.click(screen.getByRole("button", { name: "Minimize" }));
    expect(bridge.minimizeWindow).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Maximise" }));
    expect(bridge.toggleMaximizeWindow).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(bridge.closeWindow).toHaveBeenCalledTimes(1);
  });

  it("switches the maximize button to Restore when the window is maximized", async () => {
    setMaximized(true);
    render(<CaptionButtons />);

    expect(await screen.findByRole("button", { name: "Restore" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Maximise" })).toBeNull();
  });

  it("uses the 40px squircle shape in the compact variant and keeps the danger hover on Close", () => {
    render(<CaptionButtons variant="compact" />);
    for (const name of ["Minimize", "Maximise", "Close"]) {
      const button = screen.getByRole("button", { name });
      expect(button.className).toContain("h-10");
      expect(button.className).toContain("w-10");
      expect(button.className).toContain("rounded-[12px]");
      expect(button.className).toContain("[corner-shape:squircle]");
      expect(button.querySelector("svg")).not.toBeNull();
    }
    expect(screen.getByRole("button", { name: "Close" }).className).toContain("hover:bg-[rgb(var(--danger))]");
    expect(screen.getByRole("button", { name: "Minimize" }).className).not.toContain("hover:bg-[rgb(var(--danger))]");
  });

  it("packs the compact buttons with no gap", () => {
    render(<CaptionButtons variant="compact" />);
    const group = screen.getByRole("button", { name: "Minimize" }).parentElement;
    expect(group?.className).toContain("gap-0");
    expect(group?.className).not.toContain("gap-2");
  });

  it("moves focus through Minimize, Maximize and Close in order with Tab", async () => {
    const user = userEvent.setup();
    render(<CaptionButtons />);

    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Minimize" }));

    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Maximise" }));

    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
  });
});
