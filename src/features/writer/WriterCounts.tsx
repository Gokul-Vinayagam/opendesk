export default function WriterCounts({
  text,
  paragraphs,
  pages,
}: {
  text: string;
  paragraphs: number;
  pages: number;
}) {
  return (
    <footer className="writer-counts">
      <span>{text.trim() ? text.trim().split(/\s+/u).length : 0} words</span>
      <span>{text.length} characters</span>
      <span>{paragraphs} paragraphs</span>
      <span>~{pages} pages · confirm in print preview</span>
      <span>Ctrl/⌘ S save · Ctrl/⌘ P print</span>
    </footer>
  );
}
