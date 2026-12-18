import { getPartnerSession } from "@/lib/auth";
import {
  subscribePartnerOrders,
  type PartnerOrderEvent,
} from "@/lib/realtime";

export async function GET(request: Request) {
  const session = await getPartnerSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const restaurantId = session.restaurantId;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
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

      sendEvent("connected", { restaurantId });

      const unsubscribe = subscribePartnerOrders((evt: PartnerOrderEvent) => {
        if (evt.restaurantId !== restaurantId) return;
        sendEvent("new_order", evt);
      });

      const heartbeat = setInterval(() => {
        safeEnqueue(": ping\n\n");
      }, 20_000);

      const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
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
