import { describe, expect, it } from "vitest";
import {
  buildPortalFpNotes,
  isPortalFpRequestNotes,
  stripPortalFpNotes,
} from "../domain/schedule/pending-request.js";

describe("portal FP request markers", () => {
  it("marca folga pedida criada pelo portal", () => {
    expect(buildPortalFpNotes()).toBe("__PORTAL_FP__");
    expect(buildPortalFpNotes("observação")).toBe("__PORTAL_FP__ observação");
  });

  it("identifica solicitações do colaborador vs cadastro admin", () => {
    expect(isPortalFpRequestNotes("__PORTAL_FP__", "APPROVED")).toBe(true);
    expect(isPortalFpRequestNotes(null, "PENDING")).toBe(true);
    expect(isPortalFpRequestNotes("cadastro admin", "APPROVED")).toBe(false);
    expect(isPortalFpRequestNotes(null, "REJECTED")).toBe(false);
  });

  it("remove prefixo interno das notas exibidas", () => {
    expect(stripPortalFpNotes("__PORTAL_FP__ obs")).toBe("obs");
    expect(stripPortalFpNotes("__PORTAL_FP__")).toBeNull();
  });
});
