export default function PenSettings({
  penColor,
  setPenColor,
  penWidth,
  setPenWidth,
}: {
  penColor: string;
  setPenColor: (v: string) => void;
  penWidth: number;
  setPenWidth: (v: number) => void;
}) {
  return (
    <>
      <label>
        Ink color
        <input
          aria-label="Ink color"
          type="color"
          value={penColor}
          onChange={(e) => setPenColor(e.target.value)}
        />
      </label>
      <label>
        Ink width
        <input
          aria-label="Ink width"
          type="range"
          min="2"
          max="24"
          value={penWidth}
          onChange={(e) => setPenWidth(Number(e.target.value))}
        />
      </label>
    </>
  );
}
