import Icon from './Icon.jsx';

// ---- loading skeletons: grey shapes where content will appear (no spinners, no fake numbers) ----
export const Sk = ({ className = '', style }) => <span className={'sk ' + className} style={style} />;

export function SkRows({ rows = 5 }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => <Sk key={i} className="sk-row" />)}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Sk className="sk-title" />
      <Sk className="sk-line" style={{ width: '60%' }} />
      <div className="grid" style={{ marginTop: 18 }}>
        <Sk className="sk-card" /><Sk className="sk-card" /><Sk className="sk-card" />
      </div>
      <div className="card"><SkRows rows={5} /></div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Sk className="sk-hero" />
      <div className="grid"><Sk className="sk-card" /><Sk className="sk-card" /><Sk className="sk-card" /></div>
      <div className="card"><SkRows rows={6} /></div>
    </div>
  );
}

// An error you can act on. Never hides the problem; offers a retry.
export function ErrorBox({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="alert error" role="alert">
      <span>{error}</span>
      {onRetry && (
        <button type="button" className="btn small danger ghost" onClick={onRetry}>
          <Icon name="refresh" /> Try again
        </button>
      )}
    </div>
  );
}
