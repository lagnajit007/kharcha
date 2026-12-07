import { useState } from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { Text } from "react-native";
import { useDelayedLoading } from "./use-delayed-loading";

function Probe({ initialLoading }: { initialLoading: boolean }) {
  const [loading, setLoading] = useState(initialLoading);
  const visible = useDelayedLoading(loading);
  return (
    <>
      <Text testID="visible">{visible ? "yes" : "no"}</Text>
      <Text testID="toggle" onPress={() => setLoading((v) => !v)}>
        toggle
      </Text>
    </>
  );
}

describe("useDelayedLoading", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("shows nothing when loading finishes under 150 ms", async () => {
    const { getByTestId } = await render(<Probe initialLoading />);
    expect(getByTestId("visible").props.children).toBe("no");
    await act(async () => {
      jest.advanceTimersByTime(140);
    });
    expect(getByTestId("visible").props.children).toBe("no");
    await fireEvent.press(getByTestId("toggle"));
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    expect(getByTestId("visible").props.children).toBe("no");
  });

  it("shows after 150 ms and holds for at least 300 ms once shown", async () => {
    const { getByTestId } = await render(<Probe initialLoading />);
    await act(async () => {
      jest.advanceTimersByTime(150);
    });
    expect(getByTestId("visible").props.children).toBe("yes");

    // Stop loading immediately after it became visible; must remain visible >= 300 ms.
    await fireEvent.press(getByTestId("toggle"));
    await act(async () => {
      jest.advanceTimersByTime(250);
    });
    expect(getByTestId("visible").props.children).toBe("yes");

    await act(async () => {
      jest.advanceTimersByTime(50);
    });
    expect(getByTestId("visible").props.children).toBe("no");
  });
});
