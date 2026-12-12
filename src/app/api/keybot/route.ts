import {
  isZodError,
  jsonError,
  jsonOk,
  jsonZodError,
} from "@/lib/api";
import { invokeKeybotAgent } from "@/lib/agent";
import {
  keybotApiResponseSchema,
  keybotRequestSchema,
  keybotResponseSchema,
} from "@/lib/keybot";
import {
  KEYBOT_STREAM_CONTENT_TYPE,
  type KeybotStreamEvent,
} from "@/lib/keybot/stream";

export async function POST(request: Request) {
  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return jsonError({
      code: "invalid_json",
      message: "Request body must be valid JSON.",
      status: 400,
    });
  }

  try {
    const parsedRequest = keybotRequestSchema.parse(payload);

    // v2 WS1 stage (d): stream only when the client asks for it. Validation
    // errors above still come back as plain JSON 400s.
    if ((request.headers.get("accept") ?? "").includes(KEYBOT_STREAM_CONTENT_TYPE)) {
      return streamKeybotReply(parsedRequest);
    }

    // The trace (tool calls, tokens) is for scripts and logs, not the browser.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { trace, ...result } = await invokeKeybotAgent(parsedRequest);

    return jsonOk(keybotApiResponseSchema, {
      success: true,
      data: result,
    });
  } catch (error) {
    if (isZodError(error)) {
      return jsonZodError(error, "Invalid Keybot request.");
    }

    throw error;
  }
}

function streamKeybotReply(parsedRequest: Parameters<typeof invokeKeybotAgent>[0]) {
  const encoder = new TextEncoder();

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: KeybotStreamEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };

      try {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { trace, ...result } = await invokeKeybotAgent(parsedRequest, { onEvent: send });
        send({ type: "done", data: keybotResponseSchema.parse(result) });
      } catch (error) {
        console.error("Keybot stream failed", error);
        send({ type: "error", message: "Meg could not answer right now." });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": `${KEYBOT_STREAM_CONTENT_TYPE}; charset=utf-8`,
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
