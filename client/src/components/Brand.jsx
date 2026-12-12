import { Link } from 'react-router-dom';

// "SADAQAH FUND" as live text, so it follows the theme (green + gold on white, brighter on black)
export function Wordmark({ tagline = false }) {
  return (
    <div className="wordmark">
      <span className="w1">SADAQAH</span> <b>FUND</b>
      {tagline && <small>Charity does not decrease wealth.</small>}
    </div>
  );
}

export default function Brand() {
  return (
    <Link to="/" className="brand" aria-label="Sadaqah Fund home">
      <img src="/logo-icon.png" alt="" />
      <Wordmark tagline />
    </Link>
  );
}
