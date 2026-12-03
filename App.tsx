import { useEffect, useState } from "react";

interface BridgeStatus {
  ok: boolean;
  service: string;
  port: number | string;
  tunnel?: { status: string; url: string | null };
  repository?: { provider: string; slug: string; remoteUrl: string | null; branch: string };
}

interface RepoOverview {
  ok: boolean;
  branch: string;
  dirtyFilesCount: number;
  topDirectories: string[];
  tasksSummary: { total: number; pending: number; completed: number };
  recentCommits: Array<{ sha: string; message: string }>;
}

interface RagResult {
  id: string | null;
  title: string;
  score: number | null;
  snippet: string;
}

const DEFAULT_BASE_URL = "https://teens-variance-query-subscriptions.trycloudflare.com";

export default function App() {
  const [baseUrl, setBaseUrl] = useState<string>(
    () => localStorage.getItem("torre_base_url") || DEFAULT_BASE_URL
  );
  const [accessKey, setAccessKey] = useState<string>(
    () => localStorage.getItem("torre_access_key") || ""
  );
  const [status, setStatus] = useState<BridgeStatus | null>(null);
  const [overview, setOverview] = useState<RepoOverview | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<RagResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const normalizedBase = baseUrl.trim().replace(/\/+$/, "");

  function buildHeaders(): HeadersInit {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (accessKey.trim()) {
      headers["x-access-key"] = accessKey.trim();
    }
    return headers;
  }

  async function refreshConnection() {
    if (!normalizedBase) return;
    setLoading(true);
    setError(null);
    localStorage.setItem("torre_base_url", normalizedBase);
    localStorage.setItem("torre_access_key", accessKey);
    try {
      const statusResp = await fetch(`${normalizedBase}/api/aistudio/status`);
      if (!statusResp.ok) throw new Error(`Status HTTP ${statusResp.status}`);
      const statusJson: BridgeStatus = await statusResp.json();
      setStatus(statusJson);

      const ovResp = await fetch(`${normalizedBase}/api/aistudio/repo-overview`, {
        headers: buildHeaders(),
      });
      if (ovResp.ok) {
        setOverview(await ovResp.json());
      } else if (ovResp.status === 401 || ovResp.status === 403) {
        setOverview(null);
        setError("Conectado al puente (/status OK), pero falta x-access-key válida para /repo-overview.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de conexión con Torre MDC");
    } finally {
      setLoading(false);
    }
  }

  async function runRagQuery(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim() || !normalizedBase) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(`${normalizedBase}/api/aistudio/query`, {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify({ query: query.trim(), limit: 8 }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
      setResults(Array.isArray(data.results) ? data.results : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error consultando HybridRAG");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshConnection();
  }, []);

  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: 24 }}>
      <h1 style={{ marginTop: 0, fontSize: 24 }}>Proyectos-GitHub-Repo · Torre MDC Bridge</h1>

      <section style={{ background: "#111827", padding: 16, borderRadius: 10, marginBottom: 16, border: "1px solid #1f2937" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 10, alignItems: "end" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
            URL Base (Túnel Cloudflare o http://localhost:4173)
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://....trycloudflare.com"
              style={{ padding: 8, borderRadius: 6, border: "1px solid #374151", background: "#0b1020", color: "#fff" }}
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
            Gate Key (x-access-key, solo navegador)
            <input
              type="password"
              value={accessKey}
              onChange={(e) => setAccessKey(e.target.value)}
              placeholder="Opcional en localhost; requerida en túnel"
              style={{ padding: 8, borderRadius: 6, border: "1px solid #374151", background: "#0b1020", color: "#fff" }}
            />
          </label>
          <button
            onClick={refreshConnection}
            disabled={loading}
            style={{ padding: "9px 16px", borderRadius: 6, border: 0, background: "#2563eb", color: "#fff", cursor: "pointer", fontWeight: 600 }}
          >
            {loading ? "Conectando..." : "Conectar"}
          </button>
        </div>
        {error && <p style={{ color: "#f87171", marginBottom: 0, fontSize: 13 }}>{error}</p>}
      </section>

      {status && (
        <section style={{ background: "#111827", padding: 16, borderRadius: 10, marginBottom: 16, border: "1px solid #1f2937" }}>
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Estado de Conexión</h2>
          <div style={{ fontSize: 14, lineHeight: 1.7 }}>
            <div><strong>Servicio:</strong> {status.service} (puerto {status.port})</div>
            <div><strong>Repositorio:</strong> {status.repository?.slug} ({status.repository?.branch})</div>
            <div><strong>Túnel:</strong> {status.tunnel?.status} — {status.tunnel?.url || "N/A"}</div>
          </div>
        </section>
      )}

      {overview && (
        <section style={{ background: "#111827", padding: 16, borderRadius: 10, marginBottom: 16, border: "1px solid #1f2937" }}>
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Resumen del Repositorio</h2>
          <p style={{ fontSize: 14 }}>
            Tareas: <strong>{overview.tasksSummary.completed}/{overview.tasksSummary.total}</strong> completadas · Cambios locales: <strong>{overview.dirtyFilesCount}</strong>
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
            {overview.topDirectories.map((dir) => (
              <span key={dir} style={{ background: "#1f2937", padding: "4px 8px", borderRadius: 6, fontSize: 12 }}>{dir}</span>
            ))}
          </div>
          <div style={{ fontSize: 13 }}>
            <strong>Últimos commits:</strong>
            <ul style={{ paddingLeft: 18, marginBottom: 0 }}>
              {overview.recentCommits.map((c) => (
                <li key={c.sha}><code>{c.sha}</code> {c.message}</li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section style={{ background: "#111827", padding: 16, borderRadius: 10, border: "1px solid #1f2937" }}>
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Consulta HybridRAG</h2>
        <form onSubmit={runRagQuery} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar en documentación y contratos..."
            style={{ flex: 1, padding: 8, borderRadius: 6, border: "1px solid #374151", background: "#0b1020", color: "#fff" }}
          />
          <button
            type="submit"
            disabled={loading}
            style={{ padding: "8px 16px", borderRadius: 6, border: 0, background: "#059669", color: "#fff", cursor: "pointer", fontWeight: 600 }}
          >
            Consultar
          </button>
        </form>
        {results.map((r, i) => (
          <div key={`${r.id}-${i}`} style={{ padding: 10, borderRadius: 6, background: "#0b1020", marginBottom: 8, border: "1px solid #1f2937" }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>{r.title} {r.score !== null ? `(${r.score})` : ""}</div>
            <div style={{ fontSize: 11, color: "#9ca3af", marginBottom: 4 }}>{r.id}</div>
            <div style={{ fontSize: 13, whiteSpace: "pre-wrap" }}>{r.snippet}</div>
          </div>
        ))}
      </section>
    </div>
  );
}
