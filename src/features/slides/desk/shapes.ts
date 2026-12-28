// Normalized, self-contained geometry. PowerPoint receives editable preset shapes.
export const paths = {
  triangle: 'M50 0L100 100H0Z',
  rtTriangle: 'M0 0V100H100Z',
  diamond: 'M50 0L100 50L50 100L0 50Z',
  parallelogram: 'M25 0H100L75 100H0Z',
  trapezoid: 'M24 0H76L100 100H0Z',
  hexagon: 'M25 0H75L100 50L75 100H25L0 50Z',
  pentagon: 'M50 0L100 38L81 100H19L0 38Z',
  octagon: 'M29 0H71L100 29V71L71 100H29L0 71V29Z',
  star5: 'M50 0L62 37H100L69 61L81 100L50 76L19 100L31 61L0 37H38Z',
  chevron: 'M0 0H70L100 50L70 100H0L30 50Z',
  rightArrow: 'M0 25H65V0L100 50L65 100V75H0Z',
  leftArrow: 'M100 25H35V0L0 50L35 100V75H100Z',
  upArrow: 'M25 100V35H0L50 0L100 35H75V100Z',
  downArrow: 'M25 0V65H0L50 100L100 65H75V0Z',
  leftRightArrow: 'M0 50L25 0V25H75V0L100 50L75 100V75H25V100Z',
  plus: 'M33 0H67V33H100V67H67V100H33V67H0V33H33Z',
  heart: 'M50 100C-49 32 21 -32 50 18C79 -32 149 32 50 100Z',
};
export type Geometry = keyof typeof paths;
export function isGeometry(name: string): name is Geometry {
  return Object.hasOwn(paths, name);
}
export function shapeName(name: Geometry) {
  return name.replace(/[A-Z]/g, (s) => ' ' + s.toLowerCase()).replace('star5', 'star');
}
