import { Link } from 'react-router-dom';
export default function Logo() {
  return (
    <Link to="/" className="brand" aria-label="OpenDesk home">
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden>
        <circle
          cx="16"
          cy="16"
          r="12.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          strokeDasharray="60 19"
          transform="rotate(2 16 16)"
        />
        <circle cx="25" cy="7" r="4" fill="var(--signal)" />
      </svg>
      OpenDesk
    </Link>
  );
}
