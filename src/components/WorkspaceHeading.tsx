// Original five-column display lettering. Body text stays in the regular UI font.
const letters: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  I: [14, 4, 4, 4, 4, 4, 14],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
};
function lettering(title: string) {
  let x = 0;
  const dots: string[] = [];
  for (const char of title.toUpperCase()) {
    if (char === ' ') {
      x += 3;
      continue;
    }
    letters[char].forEach((bits, row) => {
      for (let col = 0; col < 5; col++) {
        if (bits & (16 >> col)) dots.push(`M${x + col + 0.5} ${row + 0.5}h.01`);
      }
    });
    x += 6;
  }
  return { dots: dots.join(''), width: x - 1 };
}
const regular = lettering('Make room for ideas');
const favorites = lettering('Starred files');

// Halftone shading sampled from a unit sphere. One static path per dot size.
function sphere() {
  const paths = Array.from({ length: 12 }, () => '');
  for (let x = -30; x <= 30; x++)
    for (let y = -30; y <= 30; y++) {
      const z = Math.sqrt(900 - x * x - y * y);
      if (!Number.isFinite(z)) continue;
      const light = (-0.67 * x - 0.48 * y + 0.58 * z) / 30;
      const size = Math.min(11, Math.round(2 + 9 * Math.max(0, light)));
      paths[size] += `M${x * 5} ${y * 5}h.01`;
    }
  return paths.map((d, i) => <path key={i} d={d} strokeWidth={i * 0.43} />);
}
const globe = sphere();
import { useWords } from '../lib/locale';
import { usePreferences } from '../lib/store';
export function WorkspaceHeading({ starred }: { starred: boolean }) {
  const t = useWords(),
    language = usePreferences((s) => s.locale);
  if (language !== 'en')
    return (
      <h1
        lang={language}
        style={{
          fontSize: 'clamp(18px,3vw,30px)',
          lineHeight: 1.5,
          whiteSpace: 'normal',
          height: 'auto',
        }}
      >
        {t(starred ? 'Starred files' : 'Make room for ideas.')}
      </h1>
    );
  const title = starred ? 'Starred files' : 'Make room for ideas.';
  const { dots, width } = starred ? favorites : regular;
  return (
    <>
      <svg className="orbit" viewBox="0 0 450 212" aria-hidden="true" fill="none">
        <g
          transform="translate(270 126) rotate(-28)"
          stroke="currentColor"
          strokeWidth=".85"
          opacity=".38"
        >
          <ellipse rx="221" ry="68" />
          <ellipse rx="252" ry="91" strokeDasharray="2 5" />
          <circle cx="-221" cy="0" r="5" fill="currentColor" />
        </g>
        <g transform="translate(270 126)" stroke="var(--signal)" strokeLinecap="round">
          {globe}
        </g>
      </svg>
      <h1>
        <span className="sr-only">{title}</span>
        <svg aria-hidden="true" viewBox={`0 0 ${width + 3} 7`} fill="none">
          <path d={dots} stroke="currentColor" strokeWidth=".79" strokeLinecap="round" />
          <circle cx={width + 2} cy="6.15" r=".78" fill="var(--signal)" />
        </svg>
      </h1>
    </>
  );
}
