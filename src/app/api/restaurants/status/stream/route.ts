import {
  subscribeRestaurantStatus,
  subscribeReviewUpdates,
  type RestaurantStatusEvent,
  type ReviewUpdateEvent,
} from "@/lib/realtime";
import { getRestaurantsStatusSnapshot } from "@/lib/restaurants";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slugFilter = searchParams.get("slug")?.trim().toLowerCase() || null;

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      const sendEvent = (event: string, data: unknown) => {
        safeEnqueue(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      // Send initial live snapshot immediately on connect
      try {
        const snapshot = await getRestaurantsStatusSnapshot(slugFilter ?? undefined);
        sendEvent("snapshot", { restaurants: snapshot });
      } catch {
        // Ignore initial snapshot error; stream stays open
      }

      const unsubscribe = subscribeRestaurantStatus(
        (evt: RestaurantStatusEvent) => {
          if (slugFilter && evt.slug.toLowerCase() !== slugFilter) return;
          sendEvent("status", evt);
        }
      );

      const unsubscribeReviews = subscribeReviewUpdates(
        (evt: ReviewUpdateEvent) => {
          if (slugFilter && evt.slug.toLowerCase() !== slugFilter) return;
          sendEvent("review", evt);
        }
      );

      // Keepalive comment every 20 seconds so proxies/browsers keep connection open
      const heartbeat = setInterval(() => {
        safeEnqueue(": ping\n\n");
      }, 20_000);

      const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        unsubscribeReviews();
        try {
          controller.close();
        } catch {
          // Ignore double-close
        }
      };

      request.signal.addEventListener("abort", cleanup);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
