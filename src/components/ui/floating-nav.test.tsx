import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import FloatingNav from "./floating-nav";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

describe("FloatingNav", () => {
  it("marks the tab for the current route, including nested routes", () => {
    pathname = "/transactions/abc";
    render(<FloatingNav />);
    expect(screen.getByRole("link", { name: "Payments" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
  });

  it("shows the inbox badge only when there is something to review, capped at 99+", () => {
    pathname = "/";
    const { rerender } = render(<FloatingNav inboxCount={0} />);
    expect(screen.queryByText("to review")).toBeNull();

    rerender(<FloatingNav inboxCount={3} />);
    expect(screen.getByRole("link", { name: /Inbox/ })).toHaveTextContent("3 to review");

    rerender(<FloatingNav inboxCount={150} />);
    expect(screen.getByRole("link", { name: /Inbox/ })).toHaveTextContent("99+ to review");
  });
});
