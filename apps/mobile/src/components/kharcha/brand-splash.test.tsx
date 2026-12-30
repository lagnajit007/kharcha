import fs from "node:fs";
import path from "node:path";
import { Appearance, StyleSheet, processColor } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import * as SplashScreen from "expo-splash-screen";
import { PreviewTheme, THEME_COLORS } from "@/components/ui/theme";
import { KharchaMark, KharchaRupeeMark } from "./brand-mark";
import {
  BrandSplashOverlay,
  SPLASH_ARM_FALLBACK_MS,
  SPLASH_EXIT_MS,
  SPLASH_FAILSAFE_MS,
  SPLASH_MARK_OFFSET_Y,
  SPLASH_MARK_SIZE,
  SPLASH_REDUCED_EXIT_MS,
  SPLASH_REVEAL_MS,
  SPLASH_TAGLINE,
  SPLASH_WORDMARK,
} from "./brand-splash";

const mockUseReducedMotion = jest.fn(() => false);

jest.mock("react-native-reanimated", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const Native = jest.requireActual<typeof import("react-native")>("react-native");

  return {
    __esModule: true,
    default: {
      View: (props: Record<string, unknown>) =>
        React.createElement(Native.View, props, props.children as React.ReactNode),
      createAnimatedComponent: (component: unknown) => component,
    },
    Easing: {
      out: (fn: (t: number) => number) => fn,
      inOut: (fn: (t: number) => number) => fn,
      cubic: (t: number) => t,
    },
    useSharedValue: (initial: number) => {
      const ref = React.useRef<{
        value: number;
        get: () => number;
        set: (next: number | ((prev: number) => number)) => void;
      } | null>(null);
      if (!ref.current) {
        const box = {
          value: initial,
          get() {
            return box.value;
          },
          set(next: number | ((prev: number) => number)) {
            box.value = typeof next === "function" ? next(box.value) : next;
          },
        };
        ref.current = box;
      }
      return ref.current;
    },
    useAnimatedStyle: (updater: () => object) => updater(),
    withTiming: (toValue: number, _config?: unknown, callback?: (finished?: boolean) => void) => {
      callback?.(true);
      return toValue;
    },
    withDelay: (_delayMs: number, animation: number) => animation,
    withSpring: (toValue: number) => toValue,
    useReducedMotion: () => mockUseReducedMotion(),
  };
});

jest.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve()),
  hideAsync: jest.fn(() => Promise.resolve()),
  setOptions: jest.fn(),
}));

const MOBILE_ROOT = path.resolve(__dirname, "../../..");

type JsonNode = {
  type?: string;
  props?: Record<string, unknown>;
  children?: (JsonNode | string)[];
} | null;

function findNodesByType(node: JsonNode | JsonNode[], targetType: string): Exclude<JsonNode, null>[] {
  if (!node) return [];
  if (Array.isArray(node)) return node.flatMap((child) => findNodesByType(child, targetType));
  const matches: Exclude<JsonNode, null>[] = node.type === targetType ? [node] : [];
  for (const child of node.children ?? []) {
    if (typeof child !== "string") {
      matches.push(...findNodesByType(child, targetType));
    }
  }
  return matches;
}

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  expect(buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

async function triggerOverlayLayout(view: Awaited<ReturnType<typeof render>>) {
  await fireEvent(view.getByTestId("brand-splash-overlay"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } },
  });
}

function expectSvgPathFill(view: Awaited<ReturnType<typeof render>>, expectedColor: string) {
  const paths = findNodesByType(view.toJSON() as JsonNode, "RNSVGPath");
  const resolvedPaths = paths.length ? paths : findNodesByType(view.toJSON() as JsonNode, "Path");
  expect(resolvedPaths.length).toBeGreaterThan(0);
  const expectedPayload = processColor(expectedColor);
  expect(
    resolvedPaths.some((node) => {
      const fill = node.props?.fill as string | { type?: number; payload?: unknown } | undefined;
      return fill === expectedColor || (typeof fill === "object" && fill !== null && fill.payload === expectedPayload);
    }),
  ).toBe(true);
}

describe("BrandSplashOverlay", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseReducedMotion.mockReturnValue(false);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    {
      label: "light",
      dark: false,
      canvasBg: THEME_COLORS.light.lime,
      markColor: THEME_COLORS.light.onLime,
      wordmarkColor: THEME_COLORS.light.onLime,
      taglineColor: THEME_COLORS.light.onLime,
      taglineOpacity: 0.8,
    },
    {
      label: "dark",
      dark: true,
      canvasBg: THEME_COLORS.dark.canvas,
      markColor: THEME_COLORS.dark.lime,
      wordmarkColor: THEME_COLORS.dark.lime,
      taglineColor: THEME_COLORS.dark.textMuted,
      taglineOpacity: 1,
    },
  ])("renders $label splash parity matching UI_LANGUAGE tokens and reference mockups", async (spec) => {
    const view = await render(
      <BrandSplashOverlay dark={spec.dark} startupReady={false} onDismissed={jest.fn()} />,
    );

    const overlay = view.getByTestId("brand-splash-overlay");
    const overlayStyle = StyleSheet.flatten(overlay.props.style);
    expect(overlayStyle.backgroundColor).toBe(spec.canvasBg);
    expect(overlayStyle.zIndex).toBe(2000);

    const mark = view.getByTestId("kharcha-rupee-mark");
    expect(mark.props.width).toBe(SPLASH_MARK_SIZE);
    expect(mark.props.height).toBe(SPLASH_MARK_SIZE);
    expect(SPLASH_MARK_SIZE).toBe(78);

    expectSvgPathFill(view, spec.markColor);

    const wordmark = view.getByText(SPLASH_WORDMARK);
    expect(SPLASH_WORDMARK).toBe("Kharcha");
    expect(StyleSheet.flatten(wordmark.props.style).color).toBe(spec.wordmarkColor);

    const tagline = view.getByText(SPLASH_TAGLINE);
    expect(SPLASH_TAGLINE).toBe("What your UPI payments bought");
    const taglineStyle = StyleSheet.flatten(tagline.props.style);
    expect(taglineStyle.color).toBe(spec.taglineColor);
    if (taglineStyle.opacity !== undefined) {
      expect(taglineStyle.opacity).toBeCloseTo(spec.taglineOpacity, 2);
    }
  });

  it("sets zero-duration native splash options and gates reveal arming on onLayout + two animation frames", async () => {
    const view = await render(
      <BrandSplashOverlay dark={false} startupReady={false} onDismissed={jest.fn()} />,
    );

    const rafQueue: FrameRequestCallback[] = [];
    const rafSpy = jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((cb: FrameRequestCallback) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });

    try {
      expect(SplashScreen.setOptions).not.toHaveBeenCalled();
      expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
      expect(StyleSheet.flatten(view.getByTestId("brand-splash-mark").props.style).transform).toContainEqual({
        translateY: SPLASH_MARK_OFFSET_Y,
      });
      expect(StyleSheet.flatten(view.getByTestId("brand-splash-wordmark").props.style).opacity).toBe(0);

      await triggerOverlayLayout(view);
      expect(SplashScreen.setOptions).toHaveBeenCalledTimes(1);
      expect(SplashScreen.setOptions).toHaveBeenCalledWith({ duration: 0, fade: false });
      expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
      expect(rafQueue).toHaveLength(1);

      // Frame 1: hides native splash and queues frame 2 before arming the reveal.
      await act(async () => {
        rafQueue.shift()?.(16);
      });
      expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
      expect(rafQueue).toHaveLength(1);
      expect(StyleSheet.flatten(view.getByTestId("brand-splash-wordmark").props.style).opacity).toBe(0);

      // Frame 2: arms reveal so Beat 1-3 animations begin and reveal timer starts.
      await act(async () => {
        rafQueue.shift()?.(32);
      });
      await view.rerender(<BrandSplashOverlay dark={false} startupReady={false} onDismissed={jest.fn()} />);
      expect(StyleSheet.flatten(view.getByTestId("brand-splash-mark").props.style).transform).toContainEqual({
        translateY: 0,
      });
      expect(StyleSheet.flatten(view.getByTestId("brand-splash-wordmark").props.style).opacity).toBe(1);
      expect(StyleSheet.flatten(view.getByTestId("brand-splash-tagline").props.style).opacity).toBe(1);

      // Subsequent layouts or prop updates must not re-invoke setOptions or hideAsync.
      await triggerOverlayLayout(view);
      await view.rerender(<BrandSplashOverlay dark={false} startupReady={true} onDismissed={jest.fn()} />);
      await act(async () => {
        for (const cb of rafQueue.splice(0)) cb(48);
      });
      expect(SplashScreen.setOptions).toHaveBeenCalledTimes(1);
      expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
    } finally {
      rafSpy.mockRestore();
    }
  });

  it("holds until native hide arms reveal + (~580 ms) + startupReady, switches pointerEvents='none' on exit, and calls onDismissed", async () => {
    jest.useFakeTimers();
    const onDismissed = jest.fn();

    const view = await render(
      <BrandSplashOverlay dark={false} startupReady={false} onDismissed={onDismissed} />,
    );

    expect(view.getByTestId("brand-splash-overlay").props.pointerEvents).toBe("auto");

    // Arm reveal via onLayout + 2 animation frames (hideAsync -> setRevealArmed).
    await triggerOverlayLayout(view);
    expect(SplashScreen.setOptions).toHaveBeenCalledWith({ duration: 0, fade: false });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);

    // startupReady becomes true early (100 ms), before reveal finishes (~580 ms).
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    await view.rerender(<BrandSplashOverlay dark={false} startupReady={true} onDismissed={onDismissed} />);

    await act(async () => {
      jest.advanceTimersByTime(SPLASH_REVEAL_MS - 101);
    });
    expect(onDismissed).not.toHaveBeenCalled();
    expect(view.getByTestId("brand-splash-overlay").props.pointerEvents).toBe("auto");

    // Reveal completes at ~580 ms -> exit begins with pointerEvents="none".
    await act(async () => {
      jest.advanceTimersByTime(2);
    });
    const exitingOverlay = view.getByTestId("brand-splash-overlay", { includeHiddenElements: true });
    expect(exitingOverlay.props.pointerEvents).toBe("none");
    expect(exitingOverlay.props.accessibilityElementsHidden).toBe(true);
    expect(onDismissed).not.toHaveBeenCalled();

    // Exit completes after ~200 ms -> onDismissed fires once.
    await act(async () => {
      jest.advanceTimersByTime(SPLASH_EXIT_MS);
    });
    expect(onDismissed).toHaveBeenCalledTimes(1);
  });

  it("falls back to arming reveal after SPLASH_ARM_FALLBACK_MS (150 ms) if onLayout does not fire", async () => {
    jest.useFakeTimers();
    const onDismissed = jest.fn();

    const view = await render(
      <BrandSplashOverlay dark={false} startupReady={true} onDismissed={onDismissed} />,
    );

    // Before 150 ms fallback arms reveal, wordmark stays unrevealed.
    await act(async () => {
      jest.advanceTimersByTime(SPLASH_ARM_FALLBACK_MS - 1);
    });
    expect(StyleSheet.flatten(view.getByTestId("brand-splash-wordmark").props.style).opacity).toBe(0);

    // At 150 ms fallback arms reveal; reveal completes 580 ms later.
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    await view.rerender(<BrandSplashOverlay dark={false} startupReady={true} onDismissed={onDismissed} />);
    expect(StyleSheet.flatten(view.getByTestId("brand-splash-wordmark").props.style).opacity).toBe(1);

    await act(async () => {
      jest.advanceTimersByTime(SPLASH_REVEAL_MS - 1);
    });
    expect(onDismissed).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(view.getByTestId("brand-splash-overlay", { includeHiddenElements: true }).props.pointerEvents).toBe("none");

    await act(async () => {
      jest.advanceTimersByTime(SPLASH_EXIT_MS);
    });
    expect(onDismissed).toHaveBeenCalledTimes(1);
  });

  it("waits when startupReady resolves after 580 ms, then exits cleanly and enforces the 1500 ms failsafe ceiling", async () => {
    jest.useFakeTimers();
    const onDismissed = jest.fn();

    const view = await render(
      <BrandSplashOverlay dark={true} startupReady={false} onDismissed={onDismissed} />,
    );

    await triggerOverlayLayout(view);
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await act(async () => {
      jest.advanceTimersByTime(SPLASH_REVEAL_MS + 400);
    });
    expect(onDismissed).not.toHaveBeenCalled();
    expect(view.getByTestId("brand-splash-overlay").props.pointerEvents).toBe("auto");

    await view.rerender(<BrandSplashOverlay dark={true} startupReady={true} onDismissed={onDismissed} />);
    const exitingOverlay = view.getByTestId("brand-splash-overlay", { includeHiddenElements: true });
    expect(exitingOverlay.props.pointerEvents).toBe("none");
    expect(exitingOverlay.props.accessibilityElementsHidden).toBe(true);
    expect(onDismissed).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(SPLASH_EXIT_MS);
    });
    expect(onDismissed).toHaveBeenCalledTimes(1);

    // Advancing past the 1500 ms failsafe never double-invokes onDismissed.
    await act(async () => {
      jest.advanceTimersByTime(SPLASH_FAILSAFE_MS);
    });
    expect(SPLASH_FAILSAFE_MS).toBe(1500);
    expect(onDismissed).toHaveBeenCalledTimes(1);
  });

  it("fires the 1500 ms failsafe if exit completion is stalled after startupReady", async () => {
    jest.useFakeTimers();
    const setTimeoutSpy = jest.spyOn(globalThis, "setTimeout");
    const onDismissed = jest.fn();

    await render(<BrandSplashOverlay dark={false} startupReady={true} onDismissed={onDismissed} />);

    expect(
      setTimeoutSpy.mock.calls.some(([, delay]) => delay === SPLASH_FAILSAFE_MS),
    ).toBe(true);

    // Simulate the normal arm/reveal/exit timers failing to fire while the failsafe remains armed.
    const failsafeCallIndex = setTimeoutSpy.mock.calls.findIndex(([, delay]) => delay === SPLASH_FAILSAFE_MS);
    const nonFailsafeIndices = setTimeoutSpy.mock.calls
      .map(([, delay], idx) => ({ delay, idx }))
      .filter(({ delay }) => delay === SPLASH_ARM_FALLBACK_MS || delay === SPLASH_REVEAL_MS || delay === SPLASH_EXIT_MS);

    for (const { idx } of nonFailsafeIndices) {
      const id = setTimeoutSpy.mock.results[idx]?.value as ReturnType<typeof setTimeout> | undefined;
      if (id !== undefined) clearTimeout(id);
    }

    expect(failsafeCallIndex).toBeGreaterThanOrEqual(0);
    await act(async () => {
      jest.advanceTimersByTime(SPLASH_FAILSAFE_MS - 1);
    });
    expect(onDismissed).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(onDismissed).toHaveBeenCalledTimes(1);

    setTimeoutSpy.mockRestore();
  });

  it("collapses reveal to 0 ms and dismisses within <= 100 ms when reduced motion is enabled", async () => {
    mockUseReducedMotion.mockReturnValue(true);
    jest.useFakeTimers();
    const onDismissed = jest.fn();

    const view = await render(
      <BrandSplashOverlay dark={false} startupReady={false} onDismissed={onDismissed} />,
    );

    const markStyle = StyleSheet.flatten(view.getByTestId("brand-splash-mark").props.style);
    const wordmarkStyle = StyleSheet.flatten(view.getByTestId("brand-splash-wordmark").props.style);
    const taglineStyle = StyleSheet.flatten(view.getByTestId("brand-splash-tagline").props.style);
    expect(wordmarkStyle.opacity).toBe(1);
    expect(taglineStyle.opacity).toBe(1);
    expect(markStyle.transform ?? []).not.toContainEqual({ translateY: 44 });
    expect(onDismissed).not.toHaveBeenCalled();

    await view.rerender(<BrandSplashOverlay dark={false} startupReady={true} onDismissed={onDismissed} />);
    const exitingOverlay = view.getByTestId("brand-splash-overlay", { includeHiddenElements: true });
    expect(exitingOverlay.props.pointerEvents).toBe("none");
    expect(exitingOverlay.props.accessibilityElementsHidden).toBe(true);
    expect(SPLASH_REDUCED_EXIT_MS).toBeLessThanOrEqual(100);

    await act(async () => {
      jest.advanceTimersByTime(SPLASH_REDUCED_EXIT_MS);
    });
    expect(onDismissed).toHaveBeenCalledTimes(1);
  });
});

describe("Kharcha in-app brand marks", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    { scheme: "light" as const, expectedColor: THEME_COLORS.light.neem },
    { scheme: "dark" as const, expectedColor: THEME_COLORS.dark.lime },
  ])("renders KharchaMark in $scheme theme with contrast-compliant brand color", async ({ scheme, expectedColor }) => {
    jest.spyOn(Appearance, "getColorScheme").mockReturnValue(scheme);
    const view = await render(
      <PreviewTheme value={scheme}>
        <KharchaMark size={56} />
      </PreviewTheme>,
    );

    const svg = view.getByTestId("kharcha-rupee-mark");
    expect(svg.props.width).toBe(56);
    expect(svg.props.height).toBe(56);

    expectSvgPathFill(view, expectedColor);
  });

  it("renders KharchaRupeeMark with explicit color override", async () => {
    const view = await render(<KharchaRupeeMark size={40} color={THEME_COLORS.light.onLime} />);
    const svg = view.getByTestId("kharcha-rupee-mark");
    expect(svg.props.width).toBe(40);
    expect(svg.props.height).toBe(40);
    expectSvgPathFill(view, THEME_COLORS.light.onLime);
  });
});

describe("Kharcha app.json and normalized brand asset configuration (R1)", () => {
  it("configures light/dark expo-splash-screen and Android adaptive/monochrome icons cleanly", () => {
    const appJsonPath = path.join(MOBILE_ROOT, "app.json");
    const appJson = JSON.parse(fs.readFileSync(appJsonPath, "utf8")) as {
      expo: {
        icon: string;
        android: {
          package: string;
          adaptiveIcon: {
            backgroundColor: string;
            foregroundImage: string;
            backgroundImage: string;
            monochromeImage: string;
          };
        };
        plugins: (string | [string, Record<string, unknown>])[];
      };
    };

    expect(appJson.expo.android.package).toBe("app.kharcha.android");
    expect(appJson.expo.icon).toBe("./assets/images/icon.png");

    const adaptive = appJson.expo.android.adaptiveIcon;
    expect(adaptive.backgroundColor).toBe("#B6F36A");
    expect(adaptive.foregroundImage).toBe("./assets/images/android-icon-foreground.png");
    expect(adaptive.backgroundImage).toBe("./assets/images/android-icon-background.png");
    expect(adaptive.monochromeImage).toBe("./assets/images/android-icon-monochrome.png");

    const splashEntry = appJson.expo.plugins.find(
      (plugin): plugin is [string, Record<string, unknown>] =>
        Array.isArray(plugin) && plugin[0] === "expo-splash-screen",
    );
    expect(splashEntry).toBeDefined();
    const splashConfig = splashEntry![1] as {
      backgroundColor: string;
      image: string;
      imageWidth: number;
      dark: { backgroundColor: string; image: string };
    };
    expect(splashConfig.backgroundColor).toBe("#B6F36A");
    expect(splashConfig.image).toBe("./assets/images/splash-icon-light.png");
    expect(splashConfig.imageWidth).toBe(78);
    expect(splashConfig.dark.backgroundColor).toBe("#0C110E");
    expect(splashConfig.dark.image).toBe("./assets/images/splash-icon-dark.png");

    // Verify all referenced and required brand assets exist with expected PNG dimensions.
    const requiredFiles: { rel: string; dims?: { width: number; height: number } }[] = [
      { rel: appJson.expo.icon, dims: { width: 1024, height: 1024 } },
      { rel: adaptive.foregroundImage, dims: { width: 432, height: 432 } },
      { rel: adaptive.backgroundImage, dims: { width: 432, height: 432 } },
      { rel: adaptive.monochromeImage, dims: { width: 432, height: 432 } },
      { rel: splashConfig.image, dims: { width: 512, height: 512 } },
      { rel: splashConfig.dark.image, dims: { width: 512, height: 512 } },
      { rel: "assets/images/brand/kharcha-rupee-mark.svg" },
      { rel: "assets/images/brand/kharcha-mark-light.png", dims: { width: 512, height: 512 } },
      { rel: "assets/images/brand/kharcha-mark-dark.png", dims: { width: 512, height: 512 } },
      { rel: "assets/images/brand/kharcha-logo-light.png" },
      { rel: "assets/images/brand/kharcha-logo-dark.png" },
      { rel: "assets/images/brand/kharcha-logo-light.svg" },
      { rel: "assets/images/brand/kharcha-logo-dark.svg" },
    ];

    for (const item of requiredFiles) {
      const fullPath = path.resolve(MOBILE_ROOT, item.rel);
      expect(fs.existsSync(fullPath)).toBe(true);
      if (item.dims) {
        expect(readPngDimensions(fullPath)).toEqual(item.dims);
      }
    }

    // Confirm legacy shield/splash assets have been removed.
    const removedLegacyFiles = [
      "assets/images/splash-icon.png",
      "assets/images/brand/kharcha-icon-source.svg",
      "assets/images/brand/primary-shield-reference.png",
    ];
    for (const rel of removedLegacyFiles) {
      expect(fs.existsSync(path.resolve(MOBILE_ROOT, rel))).toBe(false);
    }

    // Confirm root layout configures zero-duration native splash exit at startup.
    const layoutSource = fs.readFileSync(path.join(MOBILE_ROOT, "src/app/_layout.tsx"), "utf8");
    expect(layoutSource).toMatch(/SplashScreen\.setOptions\?\.\(\{\s*duration:\s*0,\s*fade:\s*false\s*\}\)/);
  });
});
