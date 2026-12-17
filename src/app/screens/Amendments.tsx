import { useEffect, useState } from 'react';
import { LATER_RIGHTS, checkRights, displayYear, extractionRate, boatsFloated } from '../../engine';
import { useStore } from '../store';

type Kind = 'wording' | 'threshold' | 'add' | 'remove' | 'jubilee';
const KINDS: { id: Kind; label: string }[] = [
  { id: 'wording', label: 'Change a right’s wording' },
  { id: 'threshold', label: 'Change a tripwire threshold' },
  { id: 'add', label: 'Add a new right' },
  { id: 'remove', label: 'Remove a right' },
  { id: 'jubilee', label: 'Suggest how the Jubilee ledger should work' },
];

const STEPS = [
  { n: 'Step 1', title: 'Propose', text: 'New text and a reason' },
  { n: 'Step 2', title: 'Attach evidence', text: 'A saved run or a link' },
  { n: 'Step 3', title: 'Test', text: 'Scenarios run with and without it' },
  { n: 'Step 4', title: 'Discuss', text: '30 days in the public forum' },
  { n: 'Step 5', title: 'Decide', text: 'A vote, then the next edition' },
];

interface Draft {
  kind: Kind;
  right: string;
  text: string;
  reason: string;
  link: string;
  attachRun: boolean;
  saved: string;
}

const KEY = 'tallyjibe:amendment-drafts:v1';

function loadDrafts(): Draft[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function Amendments() {
  const { world: w } = useStore();
  const rights = [...checkRights(w).map((c) => `${c.n}. ${c.title}`), ...LATER_RIGHTS.map((r) => `${r.n}. ${r.title}`)];
  const [kind, setKind] = useState<Kind>('wording');
  const [right, setRight] = useState(rights[3]);
  const [text, setText] = useState('');
  const [reason, setReason] = useState('');
  const [link, setLink] = useState('');
  const [attachRun, setAttachRun] = useState(true);
  const [drafts, setDrafts] = useState<Draft[]>(loadDrafts);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(drafts));
    } catch {
      /* drafts stay for this visit only */
    }
  }, [drafts]);

  const runLine = `${w.scenarioName}, seed “${w.seed}”, year ${displayYear(w)}: extraction ${Math.round(extractionRate(w) * 100)}%, Boats Floated ${Math.round(boatsFloated(w).all * 100)}%, ${w.ruleChanges.length} rules adopted.`;
  const proposal = [
    `Proposed amendment to the 2026 AI Bill of Rights`,
    `Type: ${KINDS.find((k) => k.id === kind)!.label}`,
    kind === 'add' || kind === 'jubilee' ? null : `Right: ${right}`,
    ``,
    `Proposed text:`,
    text || '(not written yet)',
    ``,
    `Why this change:`,
    reason || '(not written yet)',
    attachRun ? `\nEvidence (TallyJibe run): ${runLine}` : null,
    link ? `Link: ${link}` : null,
  ]
    .filter((x) => x != null)
    .join('\n');

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Amend the 2026 AI Bill of Rights</h1>
          <p>
            Anyone can propose a change. Each proposal is tested in the simulator, discussed in public for at least 30 days, and then put to a vote. Amendments
            adopted this year form the 2027 edition.
          </p>
        </div>
      </div>
      <div className="steps">
        {STEPS.map((s) => (
          <div key={s.n} className="step">
            <span className="n">{s.n}</span>
            <strong>{s.title}</strong>
            {s.text}
          </div>
        ))}
      </div>
      <div className="row">
        <section className="card grow" style={{ flexBasis: 420 }} aria-labelledby="form-h">
          <h2 id="form-h" style={{ marginBottom: 14 }}>
            Propose an amendment
          </h2>
          <div className="col" style={{ gap: 14 }}>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 8 }}>What kind of change?</legend>
              <div className="radios">
                {KINDS.map((k) => (
                  <label key={k.id} className="radio">
                    <input type="radio" name="kind" checked={kind === k.id} onChange={() => setKind(k.id)} />
                    <span>{k.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {kind === 'add' || kind === 'jubilee' ? null : (
              <label className="field">
                Which right?
                <select value={right} onChange={(e) => setRight(e.target.value)}>
                  {rights.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="field">
              {kind === 'jubilee' ? 'Which debts should a Jubilee forgive, and who pays?' : 'Your proposed text'}
              <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Write the right or threshold as you want it to read." />
            </label>
            <label className="field">
              Why this change?
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What problem does it fix, and who does it help?" />
            </label>
            <label className="radio">
              <input type="checkbox" checked={attachRun} onChange={(e) => setAttachRun(e.target.checked)} />
              <span>
                Attach this run as evidence
                <small>{runLine}</small>
              </span>
            </label>
            <label className="field">
              Or add a link
              <input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />
            </label>
            <div className="row" style={{ gap: 10 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(proposal);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2500);
                  } catch {
                    setCopied(false);
                  }
                }}
              >
                {copied ? 'Copied' : 'Copy the proposal'}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setDrafts((d) => [{ kind, right, text, reason, link, attachRun, saved: new Date().toISOString() }, ...d].slice(0, 20))}
              >
                Save draft on this device
              </button>
            </div>
            <p className="muted small">
              Public comment and co-signing open in the next release, in an amendments forum on raisethetide.app. Until then, copy your proposal and post it as a
              comment there, or send it to the TallyJibe team.
            </p>
          </div>
        </section>
        <section className="card grow" style={{ flexBasis: 300 }} aria-labelledby="preview-h">
          <h2 id="preview-h" style={{ marginBottom: 10 }}>
            Preview
          </h2>
          <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 14, margin: 0, background: 'var(--bg)', padding: 14, borderRadius: 10 }}>{proposal}</pre>
          <h3 style={{ margin: '18px 0 8px' }}>Saved drafts</h3>
          {drafts.length === 0 ? (
            <p className="muted small">None yet. Drafts stay on this device.</p>
          ) : (
            <ul className="col" style={{ margin: 0, paddingLeft: 18, gap: 6, fontSize: 14 }}>
              {drafts.map((d, i) => (
                <li key={d.saved}>
                  <button
                    type="button"
                    className="btn-link"
                    onClick={() => {
                      setKind(d.kind);
                      setRight(d.right);
                      setText(d.text);
                      setReason(d.reason);
                      setLink(d.link);
                      setAttachRun(d.attachRun);
                    }}
                  >
                    {KINDS.find((k) => k.id === d.kind)?.label}: {d.text.slice(0, 50) || 'untitled'}
                  </button>{' '}
                  <button type="button" className="btn-link small" style={{ color: 'var(--muted)' }} onClick={() => setDrafts((all) => all.filter((_, k) => k !== i))}>
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
