import { createSwipeGroup } from "./swipe-group";

it("closes only the last active row even after a delayed close from another row", () => {
  const group = createSwipeGroup();
  const first = { close: jest.fn() },
    second = { close: jest.fn() };
  group.claim(first);
  group.claim(first);
  expect(first.close).not.toHaveBeenCalled();
  group.claim(second);
  group.release(first);
  group.close();
  group.close();
  expect(first.close).toHaveBeenCalledTimes(1);
  expect(second.close).toHaveBeenCalledTimes(1);
});

it("detaches recycled cells without touching the next record", () => {
  const group = createSwipeGroup();
  const cell = { close: jest.fn() };
  group.claim(cell);
  group.release(cell);
  group.close();
  expect(cell.close).not.toHaveBeenCalled();
});
