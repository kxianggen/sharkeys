import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GlobalKeybotLauncher } from "@/components/global-keybot-launcher";
import { RATE_LIMIT_MESSAGE } from "@/lib/api/rate-limit";

// The launcher hides itself on routes that have their own Meg panel.
vi.mock("next/navigation", () => ({
  usePathname: () => "/browse",
}));

describe("GlobalKeybotLauncher", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows a friendly slow-down message when Keybot is rate limited", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response("Too Many Requests", {
            status: 429,
            headers: { "Content-Type": "text/plain" },
          }),
      ),
    );
    render(<GlobalKeybotLauncher />);

    fireEvent.click(screen.getByRole("button", { name: /Open Meg assistant/i }));
    fireEvent.change(screen.getByLabelText("Ask Meg a question"), {
      target: { value: "Quiet office board under RM500" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Send message to Meg/i }));

    expect(await screen.findByText(RATE_LIMIT_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByText(/could not reach Meg/i)).not.toBeInTheDocument();
  });

  it("shows Meg's status and text as they stream, then the final answer (stage d)", async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
    const send = (event: object) => controller.enqueue(new TextEncoder().encode(`${JSON.stringify(event)}\n`));
    const fetchMock = vi.fn(
      async () => new Response(body, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<GlobalKeybotLauncher />);

    fireEvent.click(screen.getByRole("button", { name: /Open Meg assistant/i }));
    fireEvent.change(screen.getByLabelText("Ask Meg a question"), {
      target: { value: "Which switches are quiet?" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Send message to Meg/i }));

    const headers = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<string, string>;
    expect(headers.Accept).toContain("application/x-ndjson");

    send({ type: "status", text: "Looking up parts…" });
    expect(await screen.findByText("Looking up parts…")).toBeInTheDocument();

    send({ type: "delta", text: "First try. " });
    expect(await screen.findByTestId("keybot-streaming")).toHaveTextContent("First try.");

    send({ type: "reset" });
    send({ type: "delta", text: "Silent linears are the quietest. " });
    await vi.waitFor(() =>
      expect(screen.getByTestId("keybot-streaming")).toHaveTextContent("Silent linears are the quietest."),
    );
    expect(screen.getByTestId("keybot-streaming")).not.toHaveTextContent("First try.");

    send({
      type: "done",
      data: {
        answer: "Silent linears are the quietest. Try the Penguin Silent.",
        source: "openai",
        usedCatalogContext: true,
        usedRecommendationEngine: false,
      },
    });
    controller.close();

    expect(await screen.findByText("Silent linears are the quietest. Try the Penguin Silent.")).toBeInTheDocument();
    expect(screen.queryByTestId("keybot-streaming")).not.toBeInTheDocument();
  });
});
