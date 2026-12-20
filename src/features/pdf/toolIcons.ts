import {
  PenLine,
  Signature as SignIcon,
  FilePen,
  ListChecks,
  Lock,
  Shrink,
  Eraser,
  type LucideIcon,
} from 'lucide-react';
export const tools: Record<string, LucideIcon> = {
  Markup: PenLine,
  Sign: SignIcon,
  Edit: FilePen,
  Forms: ListChecks,
  Security: Lock,
  Compress: Shrink,
  Redact: Eraser,
};
