import { describe, expect, it } from "vitest";
import {
  isoDayInMonth,
  isBlankSwapToken,
  isNoOpSelfSwap,
  snapshotForPeerOnDate,
  snapshotForSwapApply,
  snapshotFromSwapToken,
  uniquePeerSwapIsos,
  type SwapDaySnapshot,
} from "../domain/schedule/shift-swap-dates.js";

describe("shift-swap-dates", () => {
  it("isoDayInMonth só aceita o mês corrente", () => {
    expect(isoDayInMonth("2026-12-10", 2026, 12)).toBe(true);
    expect(isoDayInMonth("2026-11-10", 2026, 12)).toBe(false);
  });

  it("isBlankSwapToken trata traço e em branco", () => {
    expect(isBlankSwapToken("")).toBe(true);
    expect(isBlankSwapToken("—")).toBe(true);
    expect(isBlankSwapToken("T7")).toBe(false);
  });

  it("snapshot reconstitui T7 quando o dia ao vivo veio em branco", () => {
    const empty = { assignment: null, preAllocation: null };
    expect(snapshotFromSwapToken("T7")).toEqual({
      assignment: { shiftCode: "T7", label: null },
      preAllocation: null,
    });
    expect(snapshotForSwapApply(empty, "T7").assignment?.shiftCode).toBe("T7");
  });

  it("isNoOpSelfSwap ignora PEER e SELF com dias diferentes", () => {
    expect(isNoOpSelfSwap("PEER", ["2026-12-10"], ["2026-12-10"])).toBe(false);
    expect(isNoOpSelfSwap("SELF", ["2026-12-10"], ["2026-12-11"])).toBe(false);
    expect(isNoOpSelfSwap("SELF", ["2026-12-10"], ["2026-12-10"])).toBe(true);
  });

  it("uniquePeerSwapIsos junta origem e destino sem repetir o mesmo dia", () => {
    expect(
      uniquePeerSwapIsos([{ sourceIso: "2026-12-13", targetIso: "2026-12-11" }]),
    ).toEqual(["2026-12-11", "2026-12-13"]);
    expect(
      uniquePeerSwapIsos([{ sourceIso: "2026-12-13", targetIso: "2026-12-13" }]),
    ).toEqual(["2026-12-13"]);
  });

  it("Castanho pega o dia 11 do Vilela e Vilela pega o dia 13 do Castanho", () => {
    const empty: SwapDaySnapshot = { assignment: null, preAllocation: null };
    const t7: SwapDaySnapshot = {
      assignment: { shiftCode: "T7", label: null },
      preAllocation: null,
    };
    const t9: SwapDaySnapshot = {
      assignment: { shiftCode: "T9", label: null },
      preAllocation: null,
    };
    const sourceTokens = new Map([["2026-12-13", "T7"]]);
    const targetTokens = new Map([["2026-12-11", "T7"]]);

    const day11ToCastanho = snapshotForPeerOnDate(t7, "2026-12-11", targetTokens);
    const day11ToVilela = snapshotForPeerOnDate(t9, "2026-12-11", sourceTokens);
    const day13ToCastanho = snapshotForPeerOnDate(empty, "2026-12-13", targetTokens);
    const day13ToVilela = snapshotForPeerOnDate(t7, "2026-12-13", sourceTokens);

    expect(day11ToCastanho.assignment?.shiftCode).toBe("T7");
    expect(day11ToVilela.assignment?.shiftCode).toBe("T9");
    expect(day13ToCastanho.assignment).toBeNull();
    expect(day13ToVilela.assignment?.shiftCode).toBe("T7");
  });
});
