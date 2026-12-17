import { NextRequest } from "next/server";
import { getClinicTvBoardBySlug, subscribeClinicTv } from "@/lib/tv-pubsub";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const initial = await getClinicTvBoardBySlug(slug);

  if (!initial.found || !initial.clinicId) {
    return new Response("Clinic not found", { status: 404 });
  }

  const encoder = new TextEncoder();
  const clinicId = initial.clinicId;

  if (!initial.tvEnabled || !initial.board) {
    const payload = JSON.stringify({
      clinicName: initial.clinicName,
      clinicSlug: slug,
      tvEnabled: false,
      upgradeRequired: true,
    });
    return new Response(`event: gated\ndata: ${payload}\n\n`, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
      },
    });
  }

  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const sendEvent = (eventName: string, data: unknown) => {
        const frame = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
        controller.enqueue(encoder.encode(frame));
      };

      sendEvent("board", initial.board);

      const unsubscribe = subscribeClinicTv(clinicId, (board) => {
        sendEvent("board", board);
      });

      const keepAliveTimer = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          clearInterval(keepAliveTimer);
        }
      }, 20_000);

      cleanup = () => {
        clearInterval(keepAliveTimer);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Stream may already be closed.
        }
      };

      request.signal.addEventListener("abort", () => {
        cleanup?.();
      });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
