import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../lib/persist", () => ({
  persistStorage: () => ({ getItem: async () => null, setItem: async () => {}, removeItem: async () => {} }),
}));

import { useSettings } from "../stores/settings";
import { ThemeButton } from "./ThemeButton";

beforeEach(() => useSettings.setState({ theme: "dark", liquidGlass: false }));
afterEach(cleanup);

describe("Studio theme picker", () => {
  it("opens on the current theme, changes the material and color scheme independently and restores focus", async () => {
    const user = userEvent.setup();
    render(<ThemeButton className="" studio />);
    const trigger = screen.getByRole("button", { name: "Theme" });
    await user.click(trigger);
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Studio" }));
    await user.click(screen.getByRole("radio", { name: "Liquid Design" }));
    expect(useSettings.getState()).toMatchObject({ theme: "dark", liquidGlass: true });
    await user.click(screen.getByRole("radio", { name: "Light" }));
    expect(useSettings.getState()).toMatchObject({ theme: "light", liquidGlass: true });
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    await user.click(trigger);
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Liquid Design" }));
    await user.click(document.body);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });
});
