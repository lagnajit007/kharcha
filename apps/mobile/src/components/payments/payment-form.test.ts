import { buildInput, evenSplit, formStatus, keyForItem, keyForNew } from "./payment-form";

describe("payment form helpers (A4)", () => {
  const base = { amountText: "100", shopName: "Kirana", upiApp: "gpay", note: "", splitText: {} };

  it("needs an amount and a shop", () => {
    expect(buildInput({ ...base, amountText: "", selected: [] })).toEqual({ ok: false, error: "Enter the amount" });
    expect(buildInput({ ...base, shopName: " ", selected: [] })).toMatchObject({ ok: false });
  });

  it("one item takes the whole amount; none makes it untagged", () => {
    const one = buildInput({ ...base, selected: [keyForItem(3)] });
    expect(one).toEqual({
      ok: true,
      input: expect.objectContaining({ amountPaise: 10000, lines: [{ itemId: 3, amountPaise: 10000 }] }),
    });
    const none = buildInput({ ...base, selected: [] });
    expect(none.ok && none.input.lines).toEqual([]);
  });

  it("splits evenly to the paisa and blocks a split that doesn't add up", () => {
    const keys = [keyForItem(1), keyForNew("Bread"), keyForNew("Eggs")];
    const split = evenSplit(10000, keys);
    expect(split).toEqual({ "id:1": "33.34", "new:Bread": "33.33", "new:Eggs": "33.33" });
    expect(formStatus("100", keys, split)).toEqual({ state: "ok", diff: 0 });

    const ok = buildInput({ ...base, selected: keys, splitText: split });
    expect(ok.ok && ok.input.lines).toEqual([
      { itemId: 1, amountPaise: 3334 },
      { itemName: "Bread", amountPaise: 3333 },
      { itemName: "Eggs", amountPaise: 3333 },
    ]);

    const off = { ...split, "new:Eggs": "20" };
    expect(formStatus("100", keys, off)).toEqual({ state: "left", diff: 1333 });
    expect(buildInput({ ...base, selected: keys, splitText: off })).toMatchObject({ ok: false });
  });

  it("includes explicit item quantities when provided (C5)", () => {
    const res = buildInput({
      ...base,
      selected: [keyForItem(2), keyForNew("Bread")],
      splitText: { "id:2": "60", "new:Bread": "40" },
      qtyByKey: { "id:2": 3, "new:Bread": 1 },
    });
    expect(res).toEqual({
      ok: true,
      input: expect.objectContaining({
        lines: [
          { itemId: 2, amountPaise: 6000, qty: 3 },
          { itemName: "Bread", amountPaise: 4000, qty: 1 },
        ],
      }),
    });
  });
});
