export const STORE_TIMEZONE = "Asia/Karachi";
export const DEFAULT_OPENING_TIME = "11:00";
export const DEFAULT_CLOSING_TIME = "01:00";

const TIME_HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTimeHHMM(value: unknown): value is string {
  return typeof value === "string" && TIME_HHMM_RE.test(value.trim());
}

export function normalizeTimeHHMM(
  value: unknown,
  fallback: string
): string {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (TIME_HHMM_RE.test(trimmed)) return trimmed;
  }
  return fallback;
}

export function parseTimeToMinutes(hhmm: string): number {
  const match = TIME_HHMM_RE.exec(hhmm.trim());
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatTime12h(hhmm: string): string {
  const match = TIME_HHMM_RE.exec(hhmm.trim());
  if (!match) return hhmm;
  const hour24 = Number(match[1]);
  const minute = match[2];
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${suffix}`;
}

export function formatStoreHours(
  openingTime: string | null | undefined,
  closingTime: string | null | undefined
): string {
  const open = normalizeTimeHHMM(openingTime, DEFAULT_OPENING_TIME);
  const close = normalizeTimeHHMM(closingTime, DEFAULT_CLOSING_TIME);
  if (open === close) {
    return "Open 24 Hours";
  }
  return `${formatTime12h(open)} – ${formatTime12h(close)}`;
}

interface KarachiParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function getKarachiParts(date: Date): KarachiParts {
  // Asia/Karachi (PKT) is permanently UTC+05:00 (no DST).
  // Pure UTC offset math avoids browser/locale Intl quirks (e.g. Urdu digits or hour "24").
  const pkt = new Date(date.getTime() + 5 * 60 * 60 * 1000);
  return {
    year: pkt.getUTCFullYear(),
    month: pkt.getUTCMonth() + 1,
    day: pkt.getUTCDate(),
    hour: pkt.getUTCHours(),
    minute: pkt.getUTCMinutes(),
    second: pkt.getUTCSeconds(),
  };
}

export function formatCurrentKarachiTime(date: Date = new Date()): string {
  const pkt = getKarachiParts(date);
  const hh = String(pkt.hour).padStart(2, "0");
  const mm = String(pkt.minute).padStart(2, "0");
  return formatTime12h(`${hh}:${mm}`);
}

/**
 * Converts a local Asia/Karachi (UTC+05:00, no DST) wall-clock date/time into a UTC Date.
 */
function karachiWallClockToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number
): Date {
  // PKT is always UTC+5 (5 hours = 300 minutes ahead of UTC)
  const utcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0) - 5 * 60 * 60 * 1000;
  return new Date(utcMs);
}

/**
 * Checks whether `now` falls within [openingTime, closingTime) in Asia/Karachi.
 * Supports overnight schedules like 11:00 -> 01:00.
 */
export function isWithinStoreHours(
  openingTime: string | null | undefined,
  closingTime: string | null | undefined,
  now: Date = new Date()
): boolean {
  const open = normalizeTimeHHMM(openingTime, DEFAULT_OPENING_TIME);
  const close = normalizeTimeHHMM(closingTime, DEFAULT_CLOSING_TIME);

  const openMin = parseTimeToMinutes(open);
  const closeMin = parseTimeToMinutes(close);

  if (openMin === closeMin) return true; // 24-hour restaurant

  const pkt = getKarachiParts(now);
  const nowMin = pkt.hour * 60 + pkt.minute;

  if (openMin < closeMin) {
    // Same-day window, e.g. 09:00 -> 23:00
    return nowMin >= openMin && nowMin < closeMin;
  }

  // Overnight window, e.g. 11:00 -> 01:00
  return nowMin >= openMin || nowMin < closeMin;
}

export interface StoreScheduleState {
  manualIsOpen: boolean;
  openingTime: string | null | undefined;
  closingTime: string | null | undefined;
  lastOrderTime?: string | null | undefined;
  enforceSchedule?: boolean;
}

export function getEffectiveCutoffTime(
  closingTime: string | null | undefined,
  lastOrderTime?: string | null | undefined
): string {
  if (isValidTimeHHMM(lastOrderTime)) {
    return lastOrderTime.trim();
  }
  return normalizeTimeHHMM(closingTime, DEFAULT_CLOSING_TIME);
}

export function computeEffectiveIsOpen(
  state: StoreScheduleState,
  now: Date = new Date()
): boolean {
  if (!state.manualIsOpen) return false;
  if (state.enforceSchedule) {
    const cutoff = getEffectiveCutoffTime(
      state.closingTime,
      state.lastOrderTime
    );
    return isWithinStoreHours(state.openingTime, cutoff, now);
  }
  return true;
}

export function getClosedBannerMessage(
  state: StoreScheduleState,
  now: Date = new Date()
): string {
  const hours = formatStoreHours(state.openingTime, state.closingTime);
  const openLabel = formatTime12h(
    normalizeTimeHHMM(state.openingTime, DEFAULT_OPENING_TIME)
  );
  if (!state.manualIsOpen) {
    return `Restaurant is currently closed. Timings: ${hours}.`;
  }
  if (state.enforceSchedule) {
    const cutoff = getEffectiveCutoffTime(
      state.closingTime,
      state.lastOrderTime
    );
    if (!isWithinStoreHours(state.openingTime, cutoff, now)) {
      if (isValidTimeHHMM(state.lastOrderTime)) {
        const lastOrderLabel = formatTime12h(state.lastOrderTime.trim());
        return `Last order time (${lastOrderLabel}) has passed. Timings: ${hours}. Opens at ${openLabel}.`;
      }
      return `Outside store hours (${hours}). Opens at ${openLabel}.`;
    }
  }
  return `Restaurant is currently closed. Timings: ${hours}.`;
}

export interface ShiftWindow {
  openingTime: string;
  closingTime: string;
  hoursLabel: string;
  shiftStartIso: string;
  nextResetIso: string;
  shiftStartFormatted: string;
  nextResetFormatted: string;
}

/**
 * Computes the active business shift window based on the restaurant's opening time
 * in Asia/Karachi.
 *
 * Example (11:00 -> 01:00):
 * - Dec 16 11:00 AM -> shift started Dec 16 11:00 AM, resets Dec 17 11:00 AM.
 * - Dec 17 12:30 AM (overnight) -> still inside Dec 16 11:00 AM shift!
 * - Dec 17 11:00 AM -> fresh shift starts Dec 17 11:00 AM automatically.
 */
export function getCurrentShiftWindow(
  openingTime: string | null | undefined,
  closingTime: string | null | undefined,
  now: Date = new Date()
): ShiftWindow {
  const open = normalizeTimeHHMM(openingTime, DEFAULT_OPENING_TIME);
  const close = normalizeTimeHHMM(closingTime, DEFAULT_CLOSING_TIME);
  const openMin = parseTimeToMinutes(open);
  const openHour = Math.floor(openMin / 60);
  const openMinute = openMin % 60;

  const pkt = getKarachiParts(now);
  const nowMin = pkt.hour * 60 + pkt.minute;

  // If current PKT time is before today's opening time, the active shift started yesterday at openTime
  const baseDate = new Date(Date.UTC(pkt.year, pkt.month - 1, pkt.day));
  if (nowMin < openMin) {
    baseDate.setUTCDate(baseDate.getUTCDate() - 1);
  }

  const startUtc = karachiWallClockToUtc(
    baseDate.getUTCFullYear(),
    baseDate.getUTCMonth() + 1,
    baseDate.getUTCDate(),
    openHour,
    openMinute
  );

  const nextDate = new Date(baseDate.getTime());
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  const nextResetUtc = karachiWallClockToUtc(
    nextDate.getUTCFullYear(),
    nextDate.getUTCMonth() + 1,
    nextDate.getUTCDate(),
    openHour,
    openMinute
  );

  const fmt = new Intl.DateTimeFormat("en-PK", {
    timeZone: STORE_TIMEZONE,
    day: "2-digit",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  return {
    openingTime: open,
    closingTime: close,
    hoursLabel: formatStoreHours(open, close),
    shiftStartIso: startUtc.toISOString(),
    nextResetIso: nextResetUtc.toISOString(),
    shiftStartFormatted: fmt.format(startUtc),
    nextResetFormatted: fmt.format(nextResetUtc),
  };
}
