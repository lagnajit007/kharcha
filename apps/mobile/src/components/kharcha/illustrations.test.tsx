import { StyleSheet } from "react-native";
import { render } from "@testing-library/react-native";
import { IllustrationView, ILLUSTRATIONS } from "./illustrations";

describe("Kharcha illustration registry", () => {
  it("registers supplied illustrations with valid proportions and screen intent", () => {
    expect(Object.keys(ILLUSTRATIONS)).toEqual([
      "welcomeLedger",
      "privacyShield",
      "appLockVault",
      "emptyHomeSms",
      "emptyPaymentsLedger",
      "emptyItemsStack",
      "searchNoResults",
      "unrecognisedInbox",
    ]);
    for (const entry of Object.values(ILLUSTRATIONS)) {
      expect(entry.source).toBeTruthy();
      expect(entry.aspectRatio).toBeGreaterThan(0);
      expect(entry.description.length).toBeGreaterThan(0);
      expect(entry.intendedUse.length).toBeGreaterThan(0);
    }
  });

  it("keeps the supplied image aspect ratio and exposes its useful description", async () => {
    const view = await render(<IllustrationView id="privacyShield" maxWidth={300} maxHeight={240} />);
    const image = view.getByTestId("illustration-privacyShield");
    const bounds = StyleSheet.flatten(view.getByTestId("illustration-container-privacyShield").props.style);

    expect(image.props.resizeMode).toBe("contain");
    expect(image.props.accessible).toBe(true);
    expect(image.props.accessibilityLabel).toBe(ILLUSTRATIONS.privacyShield.description);
    expect(bounds.width / bounds.height).toBeCloseTo(ILLUSTRATIONS.privacyShield.aspectRatio, 5);
  });

  it("hides decorative artwork from screen readers", async () => {
    const view = await render(<IllustrationView id="welcomeLedger" accessibilityMode="decorative" />);
    const image = view.getByTestId("illustration-welcomeLedger", { includeHiddenElements: true });

    expect(image.props.accessible).toBe(false);
    expect(image.props.accessibilityLabel).toBeUndefined();
    expect(image.props.importantForAccessibility).toBe("no-hide-descendants");
  });
});
