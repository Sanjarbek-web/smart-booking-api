import { generateAvailableSlots } from "./appointments.util";
const date = (time: string) => new Date(`2030-01-07T${time}:00.000Z`);
const start = date("09:00"),
  end = date("11:00"),
  now = date("08:00");
describe("available slots", () => {
  it("keeps adjacent slots and removes actual overlaps", () => {
    expect(
      generateAvailableSlots(
        start,
        end,
        30,
        [{ startAt: date("09:30"), endAt: date("10:00") }],
        now,
      ),
    ).toEqual(
      [date("09:00"), date("10:00"), date("10:30")].map((d) => d.toISOString()),
    );
  });
  it("detects bookings that started before opening", () => {
    expect(
      generateAvailableSlots(
        start,
        end,
        30,
        [{ startAt: date("08:30"), endAt: date("09:15") }],
        now,
      )[0],
    ).toBe(date("09:30").toISOString());
  });
  it("excludes past slots and slots extending past closing", () => {
    expect(
      generateAvailableSlots(start, date("10:45"), 30, [], date("09:30")),
    ).toEqual([date("10:00").toISOString()]);
  });
  it("returns no slots when the service cannot fit", () => {
    expect(generateAvailableSlots(start, end, 180, [], now)).toEqual([]);
  });
  it("rejects a non-positive duration instead of looping forever", () => {
    expect(() => generateAvailableSlots(start, end, 0, [], now)).toThrow();
  });
});
