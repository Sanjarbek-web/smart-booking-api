export interface TimeInterval {
  startAt: Date;
  endAt: Date;
}

/** Slots use a fixed grid starting at opening time; intervals are half-open. */
export function generateAvailableSlots(
  dayStart: Date,
  dayEnd: Date,
  durationMinutes: number,
  appointments: TimeInterval[],
  now = new Date(),
): string[] {
  const step = durationMinutes * 60_000;
  if (
    !Number.isFinite(step) ||
    step <= 0 ||
    !Number.isFinite(dayStart.getTime()) ||
    !Number.isFinite(dayEnd.getTime())
  ) {
    throw new Error("Invalid slot boundaries or duration");
  }
  const slots: string[] = [];
  for (
    let start = dayStart.getTime();
    start + step <= dayEnd.getTime();
    start += step
  ) {
    if (start <= now.getTime()) continue;
    const overlaps = appointments.some(
      (a) => a.startAt.getTime() < start + step && a.endAt.getTime() > start,
    );
    if (!overlaps) slots.push(new Date(start).toISOString());
  }
  return slots;
}
