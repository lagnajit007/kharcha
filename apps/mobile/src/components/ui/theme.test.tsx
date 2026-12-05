import { Appearance, Pressable, Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { Db } from "@/db/types";
import { getSetting, setSetting } from "@/db/repo";
import { THEME_COLORS, THEME_PREFERENCE_KEY, ThemeProvider, normalizeThemePreference, useThemePreference } from "./theme";

jest.mock("@/db/repo", () => ({
  getSetting: jest.fn(),
  setSetting: jest.fn(),
}));

function PreferenceProbe() {
  const { preference, setPreference } = useThemePreference();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Selected ${preference}`} onPress={() => setPreference("dark")}>
      <Text>{preference}</Text>
    </Pressable>
  );
}

describe("appearance preference", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each(["system", "light", "dark"] as const)("accepts the %s preference", (value) => {
    expect(normalizeThemePreference(value)).toBe(value);
  });

  it("uses System when a saved value is missing or invalid", () => {
    expect(normalizeThemePreference("unexpected")).toBe("system");
  });

  it("provides semantic foreground tokens for branded and merchant surfaces", () => {
    expect(THEME_COLORS.light.onLight).toBe("#101511");
    expect(THEME_COLORS.light.onDark).toBe("#FFFFFF");
    expect(THEME_COLORS.dark.onLight).toBe("#101511");
    expect(THEME_COLORS.dark.onDark).toBe("#FFFFFF");
  });

  it("restores the saved preference and persists immediate user selection", async () => {
    const db = {} as Db;
    jest.mocked(getSetting).mockReturnValue("light");
    const setColorScheme = jest.spyOn(Appearance, "setColorScheme");

    await render(
      <ThemeProvider db={db}>
        <PreferenceProbe />
      </ThemeProvider>,
    );

    expect(getSetting).toHaveBeenCalledWith(db, THEME_PREFERENCE_KEY, "system");
    expect(screen.getByText("light")).toBeTruthy();
    expect(setColorScheme).toHaveBeenLastCalledWith("light");

    await fireEvent.press(screen.getByRole("button", { name: "Selected light" }));
    expect(setSetting).toHaveBeenCalledWith(db, THEME_PREFERENCE_KEY, "dark");
    expect(screen.getByText("dark")).toBeTruthy();
    expect(setColorScheme).toHaveBeenLastCalledWith("dark");

    setColorScheme.mockRestore();
  });
});
