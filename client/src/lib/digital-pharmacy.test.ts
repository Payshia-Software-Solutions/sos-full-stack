import { describe, expect, it } from "vitest";
import { addDose, doseText, fitDistance, formatClock, racksOf } from "./digital-pharmacy";
import { recordings } from "./digital-pharmacy-voice";

describe("digital pharmacy", () => {
  it("shows the time that is left", () => {
    expect([900, 61, 59.2, 0, -5].map(formatClock)).toEqual(["15:00", "1:01", "1:00", "0:00", "0:00"]);
  });

  it("stands further back on a narrow screen", () => {
    expect(fitDistance(2, 2, 90, 2)).toBeCloseTo(1);
    expect(fitDistance(2, 2, 90, 0.5)).toBeCloseTo(2);
  });
});

describe("the guide on a cover", () => {
  it("adds whole and half tablets, and never goes under nothing", () => {
    expect([addDose(0, 1, "Tablet"), addDose(1, 0.5, "Tablet"), addDose(0.5, -1, "Tablet"), addDose(6, 1, "Tablet")]).toEqual([1, 1.5, 0, 6]);
    expect([0, 0.5, 1, 2.5].map((dose) => doseText(dose, "Tablet"))).toEqual(["0", "½", "1", "2½"]);
  });
  it("counts a syrup in spoons of 5 ml", () => {
    expect(doseText(addDose(5, 0.5, "Syrup"), "Syrup")).toBe("7.5 ml");
  });
});

describe("recordings", () => {
  const list = { male: { "හරි.": "a.mp3", "ස්තුතියි.": "b.mp3" } };
  it("gives the files in the order of the lines, and skips empty lines", () => {
    expect(recordings("male", ["ස්තුතියි.", "", "හරි. "], list)).toEqual(["/digital-pharmacy/voice/b.mp3", "/digital-pharmacy/voice/a.mp3"]);
  });
  it("gives nothing when a line has no recording, so no half sentence is spoken", () => {
    expect(recordings("male", ["හරි.", "අලුත්"], list)).toBeNull();
    expect(recordings("female", ["හරි."], list)).toBeNull();
    expect(recordings("male", [""], list)).toBeNull();
  });
});

describe("racksOf", () => {
  const medicine = (id: number, rack: string) => ({ id, rack, name: "", strength: "", form: "", color: "" });
  it("keeps the order of the racks, leaves out empty ones, and puts an unknown rack last", () => {
    const racks = racksOf([medicine(1, "new"), medicine(2, "pain"), medicine(3, "antibiotic"), medicine(4, "pain")]);
    expect(racks.map((rack) => [rack.name, rack.medicines.map(({ id }) => id)])).toEqual([["antibiotic", [3]], ["pain", [2, 4]], ["other", [1]]]);
  });
});
