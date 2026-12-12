import Icon from './Icon.jsx';

// Previous / Next for server-paginated lists
export default function Pager({ page, pages, total, limit, onPage, busy }) {
  if (!total) return null;
  const from = (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);
  return (
    <div className="pager">
      <span className="info">Showing {from}-{to} of {total}</span>
      {pages > 1 && (
        <div className="btns">
          <button type="button" className="btn small plain" disabled={busy || page <= 1} onClick={() => onPage(page - 1)}>
            <Icon name="left" /> Previous
          </button>
          <button type="button" className="btn small plain" disabled={busy || page >= pages} onClick={() => onPage(page + 1)}>
            Next <Icon name="right" />
          </button>
        </div>
      )}
    </div>
  );
}
