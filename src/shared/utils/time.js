// Clock times, not elapsed-duration values. Preserve the caller's 12h/24h format.
export function parseClockTime(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  const twelve = text.match(
    /^(0?[1-9]|1[0-2])[:.]([0-5]\d)(?::([0-5]\d))?\s*(AM|PM)$/i,
  );
  if (twelve) {
    const hour = Number(twelve[1]);
    const period = twelve[4].toUpperCase();
    const second = Number(twelve[3] || 0);
    return {
      value: `${String(hour).padStart(2, "0")}:${twelve[2]}${second ? ":" + twelve[3] : ""} ${period}`,
      seconds:
        ((hour % 12) + (period === "PM" ? 12 : 0)) * 3600 +
        Number(twelve[2]) * 60 +
        second,
    };
  }
  const clock = text.match(/^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/);
  if (!clock) return null;
  return {
    value: `${clock[1].padStart(2, "0")}:${clock[2]}:${clock[3] || "00"}`,
    seconds:
      Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3] || 0),
  };
}
