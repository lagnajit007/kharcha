import { fireEvent, render } from "@testing-library/react-native";
import { Text } from "react-native";
import { DatabaseProvider } from "./provider";
import { KeyMismatchError, openDatabase } from "./client";

jest.mock("./client", () => ({
  openDatabase: jest.fn(),
  KeyMismatchError: class extends Error {},
  EncryptionUnavailableError: class extends Error {},
}));

it("keeps the app hidden on a key error and retries opening only on request", async () => {
  const open = jest.mocked(openDatabase);
  open
    .mockRejectedValueOnce(new KeyMismatchError("missing"))
    .mockResolvedValueOnce({} as Awaited<ReturnType<typeof openDatabase>>);
  const view = await render(
    <DatabaseProvider
      renderLoading={() => <Text>Opening</Text>}
      renderError={(reason, retry) => <Text onPress={retry}>{reason}</Text>}
    >
      <Text>Ready</Text>
    </DatabaseProvider>,
  );
  const retry = await view.findByText("key");
  expect(view.queryByText("Ready")).toBeNull();
  expect(open).toHaveBeenCalledTimes(1);
  await fireEvent.press(retry);
  expect(await view.findByText("Ready")).toBeTruthy();
  expect(open).toHaveBeenCalledTimes(2);
});
