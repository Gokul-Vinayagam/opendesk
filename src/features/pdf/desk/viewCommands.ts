import {
  Maximize,
  Scaling,
  BookOpen,
  SunMoon,
  Presentation,
  PanelTop,
  Minimize,
  Hand,
  MousePointer2,
} from 'lucide-react';
import type { Studio } from '../useStudio';
export function viewCommands(s: Studio) {
  const r = s.reader;
  return [
    ['Select', MousePointer2, () => r.setPan(false), !r.pan],
    ['Pan', Hand, () => r.setPan(!r.pan), r.pan],
    ['Night view', SunMoon, () => r.setNight(!r.night), r.night],
    ['Two pages', BookOpen, () => r.setSpread(!r.spread), r.spread],
    ['Fit width', PanelTop, () => r.setFit('width'), r.fit === 'width'],
    ['Fit page', Scaling, () => r.setFit('page'), r.fit === 'page'],
    [
      r.present ? 'Exit show' : 'Show',
      r.present ? Minimize : Presentation,
      () => {
        r.presentation(!r.present);
        r.setSpeed(0);
        r.setFit('page');
        r.setSpread(false);
      },
      r.present,
    ],
    ...(document.fullscreenEnabled
      ? [
          [
            'Full screen',
            Maximize,
            () =>
              void (
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen()
              ).catch(() => s.report('Full screen unavailable.')),
            false,
          ] as const,
        ]
      : []),
  ] as const;
}
