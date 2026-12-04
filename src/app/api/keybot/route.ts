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
} from "@/lib/keybot";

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
