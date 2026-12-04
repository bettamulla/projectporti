"use client";
import { useEffect, useState } from "react";

type P = any;
const api = async (url: string, init?: RequestInit) => {
  const r = await fetch(url, init);
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? "Request failed");
  return j;
};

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

  const refresh = () => api("/api/projects").then(setProjects).catch((e) => setErr(e.message));
  useEffect(() => { refresh(); }, []);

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
  return (
    <div className="app">
      <aside className="rail">
        <h1>Portfolio</h1>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="github.com/you/repo" aria-label="Repository URL" />
        <div className="row"><button onClick={importRepo} disabled={!url || !!busy}>{busy === "Importing" ? "Importing…" : "Import repo"}</button></div>
        {projects.length === 0 && <p className="meta">Nothing here yet. Paste a repo URL to import your first project.</p>}
        {projects.map((p) => (
          <button key={p.id} className={`item${active?.id === p.id ? " on" : ""}`} onClick={() => open(p.id)}>
            {p.repo}<small>{p.analysis.stack.slice(0, 3).join(", ")}</small>
          </button>
        ))}
      </aside>

      <main className="main">
        {err && <p className="err" role="alert">{err}</p>}
        {!active && <p className="meta">Select a project, or import one.</p>}
        {active && a && (<>
          <h1>{active.repo}</h1>
          <p className="meta">{active.owner} · {active.branch} @ {active.sha.slice(0, 7)} · read by {active.provider}</p>
          <div className="row"><button className="ghost" onClick={sync} disabled={!!busy}>{busy === "Syncing" ? "Syncing…" : "Sync with GitHub"}</button></div>
          {note && <p className="meta">{note}</p>}

          <h2>Summary</h2><p>{a.summary}</p>
          <ul className="tags">{a.stack.map((s: string) => <li key={s}>{s}</li>)}</ul>

          <h2>Is this the vision?</h2>
          <p><em>{a.inferred_vision}</em></p>
          <div className="q"><label>Correct it in your own words</label>
            <textarea value={vision} onChange={(e) => setVision(e.target.value)} /></div>
          {a.verify.map((q: string) => (
            <div className="q" key={q}><label>{q}</label>
              <textarea value={answers[q] ?? ""} onChange={(e) => setAnswers({ ...answers, [q]: e.target.value })} /></div>
          ))}
          <button onClick={confirm} disabled={!!busy}>{busy === "Assessing" ? "Assessing…" : "Confirm and reassess"}</button>

          <h2>Feedback</h2>
          {(["strengths", "gaps", "next"] as const).map((k) => (
            <div key={k}><h3 style={{ margin: ".8rem 0 0", fontSize: ".95rem" }}>{{ strengths: "Working well", gaps: "Missing", next: "Do next" }[k]}</h3>
              <ul className="plain">{a.feedback[k].map((x: string) => <li key={x}>{x}</li>)}</ul></div>
          ))}

          <h2>Files ({active.paths.length})</h2>
          <div className="files">{active.paths.slice(0, 80).map((f: string) => <button key={f} onClick={() => view(f)}>{f}</button>)}</div>
          {file && <><h3 className="meta">{file.path}</h3><pre>{file.content}</pre></>}

          {active.history.length > 0 && (<><h2>Earlier readings</h2>
            {active.history.map((h: any) => <p key={h.at} className="meta">{new Date(h.at).toLocaleDateString("en-GB")} · {h.sha.slice(0, 7)} — {h.summary}</p>)}</>)}
        </>)}
      </main>
    </div>
  );
}
