import { cn } from "./primitives";

const classes = (s: string) => s.split(" ").sort();

describe("cn with DESIGN.md tokens", () => {
  it("keeps a size and a colour together", () => {
    expect(classes(cn("font-sans text-body text-text", "font-sans-bold text-heading"))).toEqual(
      classes("font-sans-bold text-heading text-text"),
    );
    expect(classes(cn("font-sans-heavy text-hero", "text-on-hero"))).toEqual(
      classes("font-sans-heavy text-hero text-on-hero"),
    );
    expect(classes(cn("font-sans text-body text-text", "font-sans-bold text-screen-title"))).toEqual(
      classes("font-sans-bold text-screen-title text-text"),
    );
  });
  it("still lets a later colour or size win", () => {
    expect(cn("text-text", "text-text-muted")).toBe("text-text-muted");
    expect(cn("text-body", "text-caption")).toBe("text-caption");
  });
});

it("reserves text-hero for sizing so the signed amount keeps its credit color", () => {
  const { theme } = jest.requireActual("../../../tailwind.config.js");
  expect(theme.extend.fontSize.hero).toBeDefined();
  expect(theme.extend.colors.hero).toBeUndefined();
  expect(theme.extend.backgroundColor.hero).toContain("--hero");
  expect(classes(cn("text-hero", "text-credit"))).toEqual(classes("text-hero text-credit"));
});
