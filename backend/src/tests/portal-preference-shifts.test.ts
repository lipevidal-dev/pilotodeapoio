import { describe, expect, it } from "vitest";
import {
  APAO_PORTAL_PREFERENCE_SHIFT_CODES,
  PAO_PORTAL_PREFERENCE_SHIFT_CODES,
  portalPreferenceShiftCodesFor,
} from "../application/utils/portal-preference-shifts.js";

describe("portalPreferenceShiftCodesFor", () => {
  it("retorna T6–T8 para PAO", () => {
    expect(portalPreferenceShiftCodesFor("PAO")).toEqual(new Set(PAO_PORTAL_PREFERENCE_SHIFT_CODES));
  });

  it("retorna T1–T4 para APAO", () => {
    expect(portalPreferenceShiftCodesFor("APAO")).toEqual(new Set(APAO_PORTAL_PREFERENCE_SHIFT_CODES));
  });
});
