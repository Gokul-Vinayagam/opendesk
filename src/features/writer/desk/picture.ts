import { useTools } from './context';
export function usePicture() {
  const { e, close, panel, report } = useTools();
  return (src: string, alt = panel) => {
    if (src.length > 8000000) return report('Choose a smaller image.');
    if (e.commands.setImage({ src, alt })) close();
    else report('Put the cursor in a paragraph first.');
  };
}
