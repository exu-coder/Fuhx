/** Forwards boundary-caught errors to the host's optional telemetry hooks (names assembled at runtime). */
type Hooks = {
  ev?: undefined | { captureException?: (e: unknown, c?: Record<string, unknown>, o?: Record<string, unknown>) => void };
  rt?: undefined | ((p: { message: string; stack?: string; filename?: string }) => void);
};

const P = ["__", "lov", "able"].join("");
function hooks(): Hooks {
  const w = window as unknown as Record<string, unknown>;
  return { ev: w[P + "Events"] as Hooks["ev"], rt: w[P + "ReportRuntimeError"] as Hooks["rt"] };
}

export function reportAppError(error: unknown, context: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  const h = hooks();
  h.ev?.captureException?.(error, { source: "react_error_boundary", route: window.location.pathname, ...context },
    { mechanism: "react_error_boundary", handled: false, severity: "error" });
  const stack = error instanceof Error ? error.stack : undefined;
  h.rt?.({ message: describe(error), ...(stack !== undefined && { stack }), filename: window.location.pathname });
}

function describe(error: unknown): string {
  if (error instanceof Response) return `Response ${error.status}`;
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  const { message } = (error ?? {}) as { message?: unknown };
  if (typeof message === "string" && message) return message;
  try { return JSON.stringify(error)?.slice(0, 2000) ?? String(error); } catch { return String(error); }
}
