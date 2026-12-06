import { keybotResponseSchema, type KeybotResponse } from "./schemas";

/**
 * v2 WS1 stage (d): streamed Meg replies.
 *
 * The client asks with `Accept: application/x-ndjson`; /api/keybot then sends
 * one JSON event per line. Without that header the route returns the usual
 * JSON body, unchanged (the frozen simulator and the scorer use that).
 *
 *   status  what Meg is doing ("Finding builds…"); not answer text
 *   delta   answer text, released only after the guard checked the sentence
 *   reset   drop the text shown so far (a retry or fallback replaces it)
 *   done    the final, guard-approved response: the same object as the JSON API
 *   error   Meg could not answer
 */
export const KEYBOT_STREAM_CONTENT_TYPE = "application/x-ndjson";

export type KeybotProgressEvent =
  | { type: "status"; text: string }
  | { type: "delta"; text: string }
  | { type: "reset" };

export type KeybotStreamEvent =
  | KeybotProgressEvent
  | { type: "done"; data: KeybotResponse }
  | { type: "error"; message: string };

export function isKeybotStream(response: Response) {
  return (response.headers.get("content-type") ?? "").includes(KEYBOT_STREAM_CONTENT_TYPE);
}

export type KeybotStreamHandlers = {
  onStatus?: (text: string) => void;
  onDelta?: (text: string) => void;
  onReset?: () => void;
};

/**
 * Reads a streamed reply in the browser. Calls the handlers as events arrive
 * and resolves with the final response from the `done` event.
 */
export async function readKeybotStream(
  response: Response,
  handlers: KeybotStreamHandlers = {},
): Promise<KeybotResponse> {
  if (!response.body) {
    throw new Error("Meg could not answer.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const handleLine = (line: string): KeybotResponse | null => {
    if (!line.trim()) return null;
    const event = JSON.parse(line) as KeybotStreamEvent;

    switch (event.type) {
      case "status":
        handlers.onStatus?.(event.text);
        return null;
      case "delta":
        handlers.onDelta?.(event.text);
        return null;
      case "reset":
        handlers.onReset?.();
        return null;
      case "error":
        throw new Error(event.message || "Meg could not answer.");
      case "done":
        return keybotResponseSchema.parse(event.data);
      default:
        return null;
    }
  };

  for (;;) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });

    let newline: number;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline);
      buffer = buffer.slice(newline + 1);
      const result = handleLine(line);
      if (result) {
        void reader.cancel().catch(() => undefined);
        return result;
      }
    }

    if (done) {
      const result = handleLine(buffer);
      if (result) return result;
      throw new Error("Meg's reply was cut off.");
    }
  }
}
