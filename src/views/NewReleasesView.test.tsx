import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { GUEST_ACCOUNT, useAuth } from "../stores/auth";
import { NewReleasesView, clearReleasesCache } from "./NewReleasesView";

const { fetchNewReleases, marketValue } = vi.hoisted(() => ({
  fetchNewReleases: vi.fn(),
  marketValue: vi.fn(() => ({ location: "IN", lang: "en" })),
}));
vi.mock("../lib/charts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/charts")>()),
  fetchNewReleases,
}));
vi.mock("../lib/market", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/market")>()),
  marketValue,
}));

const releases = (title: string) => ({ albums: [{ id: "MPRE1", title, artist: "Nova", year: null, thumb: null }] });

afterEach(() => {
  cleanup();
  clearReleasesCache();
  fetchNewReleases.mockReset();
  marketValue.mockReset();
  useAuth.setState({ account: GUEST_ACCOUNT });
});

describe("New releases", () => {
  it("shares a pending request across visits and renders the cached result immediately", async () => {
    fetchNewReleases.mockResolvedValueOnce(releases("First release"));
    render(<NewReleasesView />).unmount();
    const second = render(<NewReleasesView />);
    await screen.findByText("First release");
    second.unmount();
    render(<NewReleasesView />);
    expect(screen.getByText("First release")).toBeTruthy();
    expect(fetchNewReleases).toHaveBeenCalledTimes(1);
  });

  it("retries failures and distinguishes an empty response", async () => {
    fetchNewReleases.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ albums: [] });
    render(<NewReleasesView />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Nothing new yet")).toBeTruthy();
    expect(fetchNewReleases).toHaveBeenCalledTimes(2);
  });

  it("never reuses the last market's or account's albums", async () => {
    fetchNewReleases.mockResolvedValueOnce(releases("India")).mockResolvedValueOnce(releases("Canada"))
      .mockResolvedValueOnce(releases("Signed in"));
    const first = render(<NewReleasesView />);
    await screen.findByText("India");
    first.unmount();
    marketValue.mockReturnValue({ location: "CA", lang: "en" });
    const second = render(<NewReleasesView />);
    expect(screen.queryByText("India")).toBeNull();
    await screen.findByText("Canada");
    second.unmount();
    useAuth.setState({ account: { ...GUEST_ACCOUNT, mode: "google", googleSub: "user2" } });
    render(<NewReleasesView />);
    expect(screen.queryByText("Canada")).toBeNull();
    await screen.findByText("Signed in");
    expect(fetchNewReleases).toHaveBeenCalledTimes(3);
  });
});
