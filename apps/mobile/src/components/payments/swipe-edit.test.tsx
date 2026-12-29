import { useMotionEnabled } from "../ui/motion";
import { fireEvent, render } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";
import { SwipeEdit } from "./swipe-edit";
import { createSwipeGroup } from "./swipe-group";

jest.mock("react-native-gesture-handler/ReanimatedSwipeable", () => () => {
  throw new Error("Reduced motion should skip swipe tracking");
});
jest.mock("react-native-reanimated", () => ({}));
jest.mock("react-native-worklets", () => ({}));
jest.mock("../ui/icons", () => ({}));
jest.mock("../ui/primitives", () => ({}));
jest.mock("../ui/motion", () => ({ useMotionEnabled: jest.fn() }));
jest.mock("expo-haptics", () => ({}));

it.each([true, false])("leaves a reachable edit action with system motion %s", async (enabled) => {
  jest.mocked(useMotionEnabled).mockReturnValue(enabled);
  const edit = jest.fn();
  const ui = await render(
    <SwipeEdit identity="preview" group={createSwipeGroup()} reduced={enabled} onEdit={edit}>
      <Pressable accessibilityRole="button" onPress={edit}>
        <Text>Edit preview</Text>
      </Pressable>
    </SwipeEdit>,
  );
  expect(edit).not.toHaveBeenCalled();
  await fireEvent.press(ui.getByRole("button"));
  expect(edit).toHaveBeenCalledTimes(1);
});
