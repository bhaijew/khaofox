import { EventEmitter } from "node:events";
import { Client } from "pg";
import { query } from "@/lib/db";

const CHANNEL = "zeelema_restaurant_status";
const ORDER_CHANNEL = "khaofox_partner_orders";
const REVIEW_CHANNEL = "khaofox_reviews";

export interface ReviewUpdateEvent {
  slug: string;
  rating: number;
  reviewCount: number;
  updatedAt: string;
}

export interface PartnerOrderEvent {
  restaurantId: string;
  orderId: string;
  orderCode: string;
  createdAt: string;
}

export interface RestaurantStatusEvent {
  id: string;
  slug: string;
  manualIsOpen: boolean;
  isOpen: boolean;
  openingTime: string;
  closingTime: string;
  enforceSchedule: boolean;
  busyMode?: boolean;
  busyExtraMins?: number;
  deliveryEnabled?: boolean;
  pickupEnabled?: boolean;
  updatedAt: string;
}

interface RealtimeGlobalState {
  emitter?: EventEmitter;
  listenerClient?: Client | null;
  listenerStarted?: boolean;
  reconnectTimer?: ReturnType<typeof setTimeout> | null;
  recentEvents?: Map<string, number>;
}

const g = globalThis as unknown as {
  __zeelemaRealtime?: RealtimeGlobalState;
};

function getState(): RealtimeGlobalState {
  if (!g.__zeelemaRealtime) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(500);
    g.__zeelemaRealtime = {
      emitter,
      listenerClient: null,
      listenerStarted: false,
      reconnectTimer: null,
      recentEvents: new Map(),
    };
  }
  return g.__zeelemaRealtime;
}

function emitDeduplicated(event: RestaurantStatusEvent): void {
  const state = getState();
  const key = `${event.id}:${event.updatedAt}:${event.isOpen}:${event.openingTime}:${event.closingTime}:${event.busyMode ?? false}:${event.busyExtraMins ?? 0}`;
  const now = Date.now();
  const recent = state.recentEvents ?? new Map<string, number>();
  state.recentEvents = recent;

  const prev = recent.get(key);
  if (prev && now - prev < 3_000) {
    return;
  }
  recent.set(key, now);
  if (recent.size > 200) {
    for (const [k, ts] of recent) {
      if (now - ts > 10_000) recent.delete(k);
    }
  }
  state.emitter?.emit("status", event);
}

function stripCustomSslParam(connectionString: string): string {
  return connectionString
    .replace(/([?&])sslmode=(?:no-verify|prefer|require)(&?)/i, (_, p1, p2) =>
      p2 ? p1 : ""
    )
    .replace(/[?&]$/, "");
}

function buildListenerSsl(connectionString: string) {
  const isLocal =
    connectionString.includes("localhost") ||
    connectionString.includes("127.0.0.1");
  const sslDisabled =
    connectionString.includes("sslmode=disable") ||
    process.env.PG_SSL === "false";
  if (isLocal || sslDisabled) return undefined;
  return { rejectUnauthorized: false };
}

function ensurePgListener(): void {
  const state = getState();
  if (state.listenerStarted) return;
  const rawConnectionString = process.env.DATABASE_URL?.trim();
  if (!rawConnectionString) return;

  state.listenerStarted = true;
  const cleanConnectionString = stripCustomSslParam(rawConnectionString);

  const connect = async () => {
    try {
      const client = new Client({
        connectionString: cleanConnectionString,
        connectionTimeoutMillis: 10_000,
        keepAlive: true,
        ssl: buildListenerSsl(rawConnectionString),
      });

      client.on("notification", (msg) => {
        if (!msg.payload) return;
        if (msg.channel === CHANNEL) {
          try {
            const parsed = JSON.parse(msg.payload) as RestaurantStatusEvent;
            emitDeduplicated(parsed);
          } catch {
            // Ignore malformed payload
          }
          return;
        }
        if (msg.channel === ORDER_CHANNEL) {
          try {
            const parsed = JSON.parse(msg.payload) as PartnerOrderEvent;
            emitOrderDeduplicated(parsed);
          } catch {
            // Ignore malformed payload
          }
          return;
        }
        if (msg.channel === REVIEW_CHANNEL) {
          try {
            const parsed = JSON.parse(msg.payload) as ReviewUpdateEvent;
            emitReviewDeduplicated(parsed);
          } catch {
            // Ignore malformed payload
          }
        }
      });

      const scheduleReconnect = () => {
        state.listenerClient = null;
        if (state.reconnectTimer) return;
        state.reconnectTimer = setTimeout(() => {
          state.reconnectTimer = null;
          void connect();
        }, 5_000);
      };

      client.on("error", () => {
        try {
          void client.end();
        } catch {
          // Ignore
        }
        scheduleReconnect();
      });

      client.on("end", () => {
        scheduleReconnect();
      });

      await client.connect();
      await client.query(`LISTEN ${CHANNEL}`);
      await client.query(`LISTEN ${ORDER_CHANNEL}`);
      await client.query(`LISTEN ${REVIEW_CHANNEL}`);
      state.listenerClient = client;
    } catch {
      state.listenerClient = null;
      if (!state.reconnectTimer) {
        state.reconnectTimer = setTimeout(() => {
          state.reconnectTimer = null;
          void connect();
        }, 8_000);
      }
    }
  };

  void connect();
}

export async function publishRestaurantStatusChange(
  event: RestaurantStatusEvent
): Promise<void> {
  // Immediate in-process broadcast (sub-millisecond, deduplicated against pg_notify echo)
  emitDeduplicated(event);

  // Cross-instance broadcast via PostgreSQL NOTIFY
  try {
    await query(`SELECT pg_notify($1, $2)`, [CHANNEL, JSON.stringify(event)]);
  } catch {
    // Non-fatal: in-process emit already succeeded and clients also poll on reconnect
  }
}

function emitOrderDeduplicated(event: PartnerOrderEvent): void {
  const state = getState();
  const key = `order:${event.orderId}`;
  const now = Date.now();
  const recent = state.recentEvents ?? new Map<string, number>();
  state.recentEvents = recent;
  const prev = recent.get(key);
  if (prev && now - prev < 5_000) return;
  recent.set(key, now);
  state.emitter?.emit("partner_order", event);
}

export async function publishPartnerOrderEvent(
  event: PartnerOrderEvent
): Promise<void> {
  emitOrderDeduplicated(event);
  try {
    await query(`SELECT pg_notify($1, $2)`, [
      ORDER_CHANNEL,
      JSON.stringify(event),
    ]);
  } catch {
    // Non-fatal: in-process emit succeeded and Partner also polls as fallback
  }
}

export function subscribePartnerOrders(
  handler: (event: PartnerOrderEvent) => void
): () => void {
  const state = getState();
  ensurePgListener();
  state.emitter?.on("partner_order", handler);
  return () => {
    state.emitter?.off("partner_order", handler);
  };
}

export function subscribeRestaurantStatus(
  handler: (event: RestaurantStatusEvent) => void
): () => void {
  const state = getState();
  ensurePgListener();
  state.emitter?.on("status", handler);
  return () => {
    state.emitter?.off("status", handler);
  };
}

function emitReviewDeduplicated(event: ReviewUpdateEvent): void {
  const state = getState();
  const key = `review:${event.slug}:${event.updatedAt}:${event.reviewCount}:${event.rating}`;
  const now = Date.now();
  const recent = state.recentEvents ?? new Map<string, number>();
  state.recentEvents = recent;
  const prev = recent.get(key);
  if (prev && now - prev < 2_000) return;
  recent.set(key, now);
  state.emitter?.emit("review", event);
}

export async function publishReviewUpdate(
  event: ReviewUpdateEvent
): Promise<void> {
  emitReviewDeduplicated(event);
  try {
    await query(`SELECT pg_notify($1, $2)`, [
      REVIEW_CHANNEL,
      JSON.stringify(event),
    ]);
  } catch {
    // Non-fatal: in-process emit already succeeded
  }
}

export function subscribeReviewUpdates(
  handler: (event: ReviewUpdateEvent) => void
): () => void {
  const state = getState();
  ensurePgListener();
  state.emitter?.on("review", handler);
  return () => {
    state.emitter?.off("review", handler);
  };
}
