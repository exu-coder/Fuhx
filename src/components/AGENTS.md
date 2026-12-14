## Architecture rules
- Success popup is decorative (server-confirmed or DEMO only); `payment_intents.gateway_info` is display-only, never settlement.
- Support chat, welcome popup and success popup mount via `DeferredExtras` (lazy, after idle) to shrink first-load code; `tx-success.ts` holds a success fired before the popup loads.
