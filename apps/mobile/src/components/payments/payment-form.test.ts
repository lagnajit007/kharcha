import { buildInput, evenSplit, formStatus, hydrateEditingLines, keyForItem, keyForNew } from "./payment-form";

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

  it("hydrates discounted receipts and unlinked/duplicate lines without discarding amounts", () => {
    const hydrated = hydrateEditingLines(
      [
        { id: 1, itemId: 10, itemName: "Milk", qty: 1, amountPaise: 5400 },
        { id: 2, itemId: 10, itemName: "Milk", qty: 1, amountPaise: 5000 },
        { id: 3, itemId: null, itemName: null, qty: 1, amountPaise: 2000 },
      ],
      1500,
    );
    expect(hydrated.selected).toEqual(["id:10", "new:Other"]);
    expect(hydrated.splitText).toEqual({ "id:10": "104", "new:Other": "20" });
    expect(hydrated.qtyByKey).toEqual({ "id:10": 2, "new:Other": 1 });
    expect(hydrated.newItems).toEqual(["Other"]);

    // Rebuilding with preserved discount reconciles 104 + 20 - 15 = 109
    const built = buildInput({
      amountText: "109",
      shopName: "Zepto",
      upiApp: "other",
      note: "",
      discountPaise: 1500,
      selected: hydrated.selected,
      splitText: hydrated.splitText,
      qtyByKey: hydrated.qtyByKey,
    });
    expect(built).toEqual({
      ok: true,
      input: expect.objectContaining({
        amountPaise: 10900,
        discountPaise: 1500,
        lines: [
          { itemId: 10, amountPaise: 10400, qty: 2 },
          { itemName: "Other", amountPaise: 2000, qty: 1 },
        ],
      }),
    });

    // Single line with discount still requires explicit pre-discount item amount
    const oneDiscount = hydrateEditingLines([{ id: 4, itemId: 7, itemName: "Combo", qty: 1, amountPaise: 12000 }], 2000);
    expect(oneDiscount.splitText).toEqual({ "id:7": "120" });
    expect(
      buildInput({
        amountText: "100",
        shopName: "Zepto",
        upiApp: "other",
        note: "",
        discountPaise: 2000,
        selected: oneDiscount.selected,
        splitText: oneDiscount.splitText,
      }),
    ).toMatchObject({
      ok: true,
      input: expect.objectContaining({ amountPaise: 10000, discountPaise: 2000 }),
    });
  });
});
