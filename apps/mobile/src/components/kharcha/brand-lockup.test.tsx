import { render } from "@testing-library/react-native";
import { BrandLockup } from "./brand-lockup";

describe("brand lockup", () => {
  it("shows the accessible Kharcha wordmark and Beta status", async () => {
    const view = await render(<BrandLockup />);

    expect(view.getByLabelText("Kharcha, Beta")).toBeTruthy();
    expect(view.getByText("BETA")).toBeTruthy();
  });
});
