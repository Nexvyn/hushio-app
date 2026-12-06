import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { EraseDialog } from "./EraseDialog";
import type { EraseSteps } from "../lib/disconnect";
import { useErase } from "../stores/erase";

type Failing = keyof EraseSteps | null;

function fakeSteps() {
  const calls: string[] = [];
  const failing: { current: Failing } = { current: null };
  const make = (name: keyof EraseSteps) => async () => {
    calls.push(name);
    if (failing.current === name) throw new Error(`${name} failed`);
  };
  const steps: EraseSteps = {
    stopSync: make("stopSync"),
    resumeSync: make("resumeSync"),
    deleteYoutubePlaylists: make("deleteYoutubePlaylists"),
    revokeTokens: make("revokeTokens"),
    removeKeyring: make("removeKeyring"),
    wipeLocal: make("wipeLocal"),
  };
  return { steps, calls, failing };
}

function open(mode: "google" | "guest" | "reset") {
  act(() => useErase.getState().open(mode));
}

afterEach(() => {
  cleanup();
  useErase.setState({ mode: null });
});

describe("EraseDialog", () => {
  it("shows the Google copy with both boxes unticked and Cancel focused", () => {
    const { steps } = fakeSteps();
    open("google");
    render(<EraseDialog steps={steps} onErased={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Disconnect Google and erase device data?" })).toBeTruthy();
    expect(screen.getByText(/Hushio signs out of Google and YouTube/)).toBeTruthy();
    const youtube = screen.getByLabelText("Also delete playlists linked to YouTube") as HTMLInputElement;
    const downloads = screen.getByLabelText("Also delete downloaded files") as HTMLInputElement;
    expect(youtube.checked).toBe(false);
    expect(downloads.checked).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
  });

  it("closes on Escape without running any step", () => {
    const { steps, calls } = fakeSteps();
    open("google");
    render(<EraseDialog steps={steps} onErased={vi.fn()} />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(useErase.getState().mode).toBeNull();
    expect(calls).toEqual([]);
  });

  it("runs the YouTube playlist step only when its box is ticked", async () => {
    const { steps, calls } = fakeSteps();
    const onErased = vi.fn();
    open("google");
    render(<EraseDialog steps={steps} onErased={onErased} />);
    fireEvent.click(screen.getByLabelText("Also delete playlists linked to YouTube"));
    fireEvent.click(screen.getByRole("button", { name: "Disconnect Google and erase device data" }));
    await waitFor(() => expect(onErased).toHaveBeenCalledTimes(1));
    expect(calls).toContain("deleteYoutubePlaylists");
    expect(calls.indexOf("revokeTokens")).toBeLessThan(calls.indexOf("wipeLocal"));
  });

  it("shows the remote error, erases nothing locally, and Retry reruns the remote steps", async () => {
    const { steps, calls, failing } = fakeSteps();
    const onErased = vi.fn();
    failing.current = "revokeTokens";
    open("google");
    render(<EraseDialog steps={steps} onErased={onErased} />);
    fireEvent.click(screen.getByRole("button", { name: "Disconnect Google and erase device data" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Couldn’t reach Google. Your device data is still there. Try again.",
    );
    expect(calls).not.toContain("wipeLocal");
    failing.current = null;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(onErased).toHaveBeenCalledTimes(1));
    expect(calls.filter((call) => call === "revokeTokens")).toHaveLength(2);
  });

  it("Erase this computer only skips the remote steps after a failure", async () => {
    const { steps, calls, failing } = fakeSteps();
    failing.current = "revokeTokens";
    open("google");
    render(<EraseDialog steps={steps} onErased={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Disconnect Google and erase device data" }));
    await screen.findByRole("alert");
    failing.current = null;
    const before = calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Erase this computer only" }));
    await waitFor(() => expect(calls).toContain("wipeLocal"));
    expect(calls.slice(before)).toEqual(["stopSync", "removeKeyring", "wipeLocal"]);
  });

  it("a failed local wipe offers Retry local cleanup without repeating the remote steps", async () => {
    const { steps, calls, failing } = fakeSteps();
    const onErased = vi.fn();
    failing.current = "wipeLocal";
    open("google");
    render(<EraseDialog steps={steps} onErased={onErased} />);
    fireEvent.click(screen.getByRole("button", { name: "Disconnect Google and erase device data" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Some device data could not be removed.",
    );
    failing.current = null;
    const before = calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Retry local cleanup" }));
    await waitFor(() => expect(onErased).toHaveBeenCalledTimes(1));
    expect(calls.slice(before)).toEqual(["stopSync", "removeKeyring", "wipeLocal"]);
  });

  it("guest mode shows only the download box and runs the local steps", async () => {
    const { steps, calls } = fakeSteps();
    const onErased = vi.fn();
    open("guest");
    render(<EraseDialog steps={steps} onErased={onErased} />);
    expect(screen.queryByLabelText("Also delete playlists linked to YouTube")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Erase device data" }));
    await waitFor(() => expect(onErased).toHaveBeenCalledTimes(1));
    expect(calls).toEqual(["stopSync", "removeKeyring", "wipeLocal"]);
  });

  it("reset shows no boxes and does not touch the remote services", async () => {
    const { steps, calls } = fakeSteps();
    open("reset");
    render(<EraseDialog steps={steps} onErased={vi.fn()} />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reset this device" }));
    await waitFor(() => expect(calls).toContain("resumeSync"));
    expect(calls).toEqual(["stopSync", "wipeLocal", "resumeSync"]);
  });

  it("returns focus to the control that opened it", () => {
    const { steps } = fakeSteps();
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    open("guest");
    render(<EraseDialog steps={steps} onErased={vi.fn()} />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});
