import { describe, expect, it } from "vitest";
import { coversOf, coversProblem, drugOf } from "./d-pad";

const cover = (medicine: string, usage = "tds", written = medicine) => ({ medicine, usage, written });

describe("D-Pad covers", () => {
  it("reads covers and writes the same text back", () => {
    const drugs_list = "Paracetamol Tablet BP 500mg tds, Amlodipine 20mg, Amoxicillin 6h";
    const covers = coversOf({ drugs_list, drugs_written_list: "Paracetamol 250mg, , Amoxil" });
    expect(covers).toEqual([
      cover("Paracetamol Tablet BP 500mg", "tds", "Paracetamol 250mg"),
      cover("Amlodipine 20mg", ""),
      cover("Amoxicillin", "6h", "Amoxil"),
    ]);
    expect(covers.map(drugOf).join(", ")).toBe(drugs_list);
    expect(coversOf({ drugs_list: "" })).toEqual([]);
  });

  it("says what stops a save", () => {
    expect(coversProblem([])).toMatch(/at least one/);
    expect(coversProblem([cover("A"), cover(" ")])).toMatch(/cover 2/);
    expect(coversProblem([cover("Vitamin B1, B6")])).toMatch(/comma/);
    expect(coversProblem([cover("A"), cover("A")])).toMatch(/same/);
    expect(coversProblem([cover("A"), cover("A", "bd")])).toBeUndefined();
  });
});
