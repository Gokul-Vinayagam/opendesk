import { Link } from 'react-router-dom';
import { Folders } from 'lucide-react';

export default function FindInside({ query }: { query: string }) {
  if (!query.trim()) return null;
  return (
    <Link className="find-inside" to="/collections/" state={{ phrase: query.trim().slice(0, 160) }}>
      <Folders size={17} aria-hidden /> Search inside files in Collections
    </Link>
  );
}
