"use client";
import { useEffect, useState } from "react";

type P = any;
const api = async (url: string, init?: RequestInit) => {
  const r = await fetch(url, init);
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? "Request failed");
  return j;
};

const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "n/a");
const time = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "n/a");
const repoUrl = (p: P) => p?.url || (p?.owner && p?.repo ? `https://github.com/${p.owner}/${p.repo}` : "");
const brief = (p: P) => p?.analysis?.summary || p?.description || "";

export default function Home() {
  const [projects, setProjects] = useState<P[]>([]);
  const [active, setActive] = useState<P | null>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [vision, setVision] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [file, setFile] = useState<{ path: string; content: string } | null>(null);

  const refresh = () => api("/api/projects").then((list: P[]) => {
    setProjects(list);
    setActive((cur: P | null) => {
      if (!cur) return cur;
      const next = list.find((p: P) => p.id === cur.id);
      if (!next) return cur;
      return { ...cur, status: next.status, statusMessage: next.statusMessage, error: next.error, updated: next.updated, sha: next.sha, fileCount: next.fileCount, description: next.description };
    });
  }).catch((e) => setErr(e.message));

  useEffect(() => { refresh(); }, []);
  useEffect(() => {
    const t = setInterval(refresh, 5000);
    const onVis = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  const statusLabel = (p: P) => p.statusMessage || ({ importing: "Importing", analyzing: "Analyzing", syncing: "Syncing", ready: "Ready", error: "Error" } as any)[p.status] || "Ready";
  const statusTone = (p: P) => p.status === "error" ? "err" : (p.status && p.status !== "ready" ? "busy" : "ok");

  const show = (p: P) => { setActive(p); setVision(p.vision ?? ""); setAnswers(p.answers ?? {}); setFile(null); setNote(""); };
  const wrap = async (label: string, fn: () => Promise<void>) => {
    setBusy(label); setErr("");
    try { await fn(); } catch (e: any) { setErr(e.message); } finally { setBusy(""); }
  };

  const importRepo = () => wrap("Importing", async () => {
    const p = await api("/api/projects", { method: "POST", body: JSON.stringify({ url }) });
    setUrl(""); show(p); await refresh();
  });
  const open = (id: string) => wrap("Opening", async () => show(await api(`/api/projects/${id}`)));
  const sync = () => wrap("Syncing", async () => {
    const p = await api(`/api/projects/${active.id}`, { method: "POST" });
    show(p); setNote(p.unchanged ? "Already up to date." : "Updated from the latest commit."); await refresh();
  });
  const confirm = () => wrap("Assessing", async () => {
    show(await api(`/api/projects/${active.id}`, { method: "PATCH", body: JSON.stringify({ vision, answers }) }));
    setNote("Assessment redone against your vision."); await refresh();
  });
  const view = (path: string) => wrap("Opening", async () => setFile(await api(`/api/projects/${active.id}?file=${encodeURIComponent(path)}`)));

  const a = active?.analysis;
  const hasSummary = !!a?.summary;
  const hasVision = !!(a?.inferred_vision || (a?.verify || []).length);
  const hasFeedback = !!(a?.feedback && (a.feedback.strengths?.length || a.feedback.gaps?.length || a.feedback.next?.length));
  const hasReading = hasSummary || hasVision || hasFeedback;

  return (
    <div className="app">
      <aside className="rail" aria-label="Projects">
        <header className="rail-head">
          <h1>Portfolio</h1>
          <p className="rail-sub">Codebase feedback, kept per repository.</p>
          <p className="plate" aria-label={`${projects.length} projects tracked`}>
            <span className="plate-figure num">{String(projects.length).padStart(2, "0")}</span>
            <span className="plate-label">projects tracked</span>
          </p>
        </header>

        <form className="import" onSubmit={(e) => { e.preventDefault(); if (url && !busy) importRepo(); }}>
          <label htmlFor="repo-url" className="field-label">Repository URL</label>
          <input id="repo-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="github.com/you/repo" autoComplete="off" />
          <button type="button" className="btn btn-primary" onClick={importRepo} disabled={!url || !!busy}>{busy === "Importing" ? "Importing..." : "Import repo"}</button>
        </form>

        {projects.length === 0 && <p className="rail-empty">Nothing here yet. Paste a repo URL to import your first project.</p>}
        <ul className="project-list">
          {projects.map((p) => (
            <li key={p.id}>
              <button className={`project${active?.id === p.id ? " on" : ""}`} onClick={() => open(p.id)} aria-current={active?.id === p.id ? "true" : undefined}>
                <span className="project-top">
                  <span className="project-name">{p.repo}</span>
                  <span className={`status ${statusTone(p)}`}>{statusLabel(p)}</span>
                </span>
                <span className="project-owner">{p.owner}</span>
                <span className="project-desc">{brief(p) || "Not analysed yet."}</span>
                <span className="project-foot">
                  <span className="num">{p.fileCount != null ? `${p.fileCount} files` : "no files"}</span>
                  <time dateTime={p.updated}>{day(p.updated)}</time>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <main className="main">
        {err && <p className="err" role="alert">{err}</p>}

        {!active && (
          <section className="empty">
            <h2>No project open</h2>
            <p>Select one from the list, or import a repository to read it.</p>
          </section>
        )}

        {active && (<>
          <header className="project-head">
            <div className="project-title">
              <h1>{active.repo}</h1>
              {repoUrl(active) && <a className="project-link" href={repoUrl(active)} target="_blank" rel="noreferrer">{repoUrl(active).replace(/^https?:\/\//, "")}</a>}
              {brief(active) && <p className="project-brief">{brief(active)}</p>}
            </div>
            <button className="btn btn-ghost" onClick={sync} disabled={!!busy}>{busy === "Syncing" ? "Syncing..." : "Sync with GitHub"}</button>
          </header>

          <dl className="facts">
            <div><dt>Owner</dt><dd>{active.owner}</dd></div>
            <div><dt>Branch</dt><dd>{active.branch || "n/a"}</dd></div>
            <div><dt>Commit</dt><dd className="num">{active.sha ? active.sha.slice(0, 7) : "n/a"}</dd></div>
            <div><dt>Provider</dt><dd>{active.provider || "n/a"}</dd></div>
            <div><dt>Status</dt><dd><span className={`status ${statusTone(active)}`}>{statusLabel(active)}</span></dd></div>
            <div><dt>Updated</dt><dd><time dateTime={active.updated}>{time(active.updated)}</time></dd></div>
          </dl>

          {active.error && <p className="err" role="alert">{active.error}</p>}
          {note && <p className="note">{note}</p>}

          {!hasReading && (
            <section className="panel">
              <h2>No feedback yet</h2>
              <p>{statusLabel(active)}. Use Sync with GitHub to read this repository and write its brief.</p>
            </section>
          )}

          {hasSummary && (
            <section className="panel">
              <h2>Summary</h2>
              <p>{a.summary}</p>
              <ul className="tags">{(a.stack || []).map((s: string) => <li key={s}>{s}</li>)}</ul>
            </section>
          )}

          {hasVision && (
            <section className="panel">
              <h2>Is this the vision?</h2>
              {a.inferred_vision && <p className="vision">{a.inferred_vision}</p>}
              <div className="q">
                <label htmlFor="vision">Correct it in your own words</label>
                <textarea id="vision" value={vision} onChange={(e) => setVision(e.target.value)} />
              </div>
              {(a.verify || []).map((q: string, i: number) => (
                <div className="q" key={q}>
                  <label htmlFor={`question-${i}`}>{q}</label>
                  <textarea id={`question-${i}`} value={answers[q] ?? ""} onChange={(e) => setAnswers({ ...answers, [q]: e.target.value })} />
                </div>
              ))}
              <button className="btn btn-primary" onClick={confirm} disabled={!!busy}>{busy === "Assessing" ? "Assessing..." : "Confirm and reassess"}</button>
            </section>
          )}

          {hasFeedback && (
            <section className="panel">
              <h2>Feedback</h2>
              <div className="feedback">
                {(["strengths", "gaps", "next"] as const).map((k) => (
                  <div className="feedback-col" key={k}>
                    <h3>{{ strengths: "Working well", gaps: "Missing", next: "Do next" }[k]}</h3>
                    <ul className="plain">{((a.feedback && a.feedback[k]) || []).map((x: string) => <li key={x}>{x}</li>)}</ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="panel">
            <h2>Files ({(active.paths || []).length})</h2>
            {(active.paths || []).length === 0
              ? <p className="meta">No files recorded yet.</p>
              : <ul className="files">{(active.paths || []).slice(0, 80).map((f: string) => <li key={f}><button onClick={() => view(f)}>{f}</button></li>)}</ul>}
            {file && (
              <div className="file-view">
                <h3>{file.path}</h3>
                <pre>{file.content}</pre>
              </div>
            )}
          </section>

          {(active.history || []).length > 0 && (
            <section className="panel">
              <h2>Earlier readings</h2>
              <table className="history">
                <thead><tr><th scope="col">Date</th><th scope="col">Commit</th><th scope="col">Summary</th></tr></thead>
                <tbody>
                  {(active.history || []).map((h: any) => (
                    <tr key={h.at}>
                      <td><time dateTime={h.at}>{day(h.at)}</time></td>
                      <td className="num">{h.sha.slice(0, 7)}</td>
                      <td>{h.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>)}
      </main>
    </div>
  );
}
