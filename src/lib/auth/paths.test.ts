import { describe, expect, it } from "vitest";
import { isPublicPath, safeNextPath } from "./paths";

describe("isPublicPath", () => {
  it("allows sign-in, the OAuth callback and PWA files", () => {
    for (const p of [
      "/sign-in",
      "/auth/callback",
      "/manifest.webmanifest",
      "/icons/icon-192.png",
      "/favicon.ico",
    ]) {
      expect(isPublicPath(p), p).toBe(true);
    }
  });

  it("protects every app route", () => {
    for (const p of [
      "/",
      "/transactions",
      "/add",
      "/inbox",
      "/insights",
      "/settings",
      "/onboarding",
    ]) {
      expect(isPublicPath(p), p).toBe(false);
    }
  });

  it("does not treat look-alike paths as public", () => {
    expect(isPublicPath("/sign-inx")).toBe(false);
    expect(isPublicPath("/authx")).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("keeps same-site paths", () => {
    expect(safeNextPath("/inbox")).toBe("/inbox");
    expect(safeNextPath("/transactions?q=milk")).toBe("/transactions?q=milk");
    expect(safeNextPath("/inbox#top")).toBe("/inbox#top");
  });

  it("falls back to Home for missing, external or looping targets", () => {
    for (const p of [
      null,
      undefined,
      "",
      "https://evil.test",
      "//evil.test",
      "/\\evil.test",
      // Tabs and newlines are stripped by URL parsing, turning these into //evil.test.
      "/\t/evil.test",
      "/\n/evil.test",
      "/\t\t//evil.test",
      "/sign-in",
      "/sign-in?next=/inbox",
    ]) {
      expect(safeNextPath(p), String(p)).toBe("/");
    }
  });
});
