import { useEffect, useState } from "react";

/** Pixel-faithful copy of Chrome's DNS failure page. Intentionally uses Chrome's own colors, not theme tokens. */
export function DeadDomain() {
  const host = "example.com";
  const [details, setDetails] = useState(false);
  useEffect(() => {
    document.title = host;
  }, []);
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 2147483647, background: "#fff", color: "#202124", fontFamily: "Roboto, 'Segoe UI', Arial, sans-serif", fontSize: 15, lineHeight: 1.55, overflowY: "auto" }}>
      <div style={{ maxWidth: 600, margin: "0 auto", padding: "14vh 24px 40px" }}>
        <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true" style={{ marginBottom: 32 }}>
          <path fill="#5f6368" d="M12 14h18l6 6h24a3 3 0 0 1 3 3v33a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3V17a3 3 0 0 1 3-3z" opacity=".9" />
          <circle cx="28" cy="38" r="2.6" fill="#fff" /><circle cx="44" cy="38" r="2.6" fill="#fff" />
          <path d="M27 50c5-5 13-5 18 0" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </svg>
        <h1 style={{ fontFamily: "Roboto, 'Segoe UI', Arial, sans-serif", letterSpacing: 0, textTransform: "none", fontSize: "1.6em", fontWeight: 400, margin: "0 0 16px", color: "#202124" }}>This site can’t be reached</h1>
        <p style={{ color: "#5f6368", margin: "0 0 12px" }}>Check if there is a typo in <strong style={{ color: "#202124" }}>{host}</strong>.</p>
        <ul style={{ color: "#5f6368", margin: "0 0 12px", paddingLeft: 22 }}>
          <li>If spelling is correct, try running Windows Network Diagnostics.</li>
        </ul>
        <div style={{ color: "#5f6368", fontSize: "0.82em", textTransform: "uppercase", marginTop: 14 }}>DNS_PROBE_FINISHED_NXDOMAIN</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 48, gap: 12, flexWrap: "wrap" }}>
          <button onClick={() => setDetails((v) => !v)} style={{ background: "none", border: 0, color: "#1a73e8", fontSize: 14, fontWeight: 500, cursor: "pointer", padding: "8px 0" }}>{details ? "Hide details" : "Details"}</button>
          <button onClick={() => location.reload()} style={{ background: "#1a73e8", color: "#fff", border: 0, borderRadius: 4, padding: "9px 22px", fontSize: 14, fontWeight: 500, cursor: "pointer" }}>Reload</button>
        </div>
        {details && (
          <div style={{ color: "#5f6368", marginTop: 24 }}>
            <p style={{ margin: "0 0 8px" }}>Check your Internet connection</p>
            <p style={{ margin: "0 0 8px", fontSize: 14 }}>Check any cables and reboot any routers, modems, or other network devices you may be using.</p>
            <p style={{ margin: 0, fontSize: 14 }}><strong>{host}</strong>’s server IP address could not be found.</p>
          </div>
        )}
      </div>
    </div>
  );
}
