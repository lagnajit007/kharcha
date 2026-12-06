import { excludeToTagFromRecent, shouldShowSwipeHint } from "./home-feed";

describe("Home feed H13/H14 helpers", () => {
  it("excludes payments shown in To-tag from Recent (H13)", () => {
    const recent = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const toTag = [{ id: 2 }, { id: 4 }];
    expect(excludeToTagFromRecent(recent, toTag)).toEqual([{ id: 1 }, { id: 3 }]);
    expect(excludeToTagFromRecent([{ id: 2 }], [{ id: 2 }])).toEqual([]);
  });

  it("hides the swipe hint after three sessions or the first swipe (H14)", () => {
    expect(shouldShowSwipeHint(1, false)).toBe(true);
    expect(shouldShowSwipeHint(3, false)).toBe(true);
    expect(shouldShowSwipeHint(4, false)).toBe(false);
    expect(shouldShowSwipeHint(1, true)).toBe(false);
  });
});
