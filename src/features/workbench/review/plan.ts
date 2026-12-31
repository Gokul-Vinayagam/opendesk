import type { Sample } from '../../collections/revisions/rules';
import { changedValues } from '../memory';
export type Entry = Sample & { flags: string[] };
export type Input = { name: string; size: number; arrayBuffer: () => Promise<ArrayBuffer> };
export type Pair = { left: Blob; right: Blob; ext: string };
export type Job = Pair & { id: string; name: string; chosen?: number[] };
export type Result = { pages?: boolean; items: Entry[]; blob?: Blob; note: string };
export const extension = (name: string) =>
  name.toLowerCase().match(/\.(opendoc|opensheet|openslides|ocr|docx|pptx|xlsx|pdf)$/)?.[1];
export class Review {
  items: Entry[] = [];
  budget = 1000000;
  selected: Set<number>;
  constructor(readonly job: Job) {
    this.selected = new Set(job.chosen);
  }
  add(where: string, before: string, after: string, extra: string[] = []) {
    this.budget -= where.length + before.length + after.length;
    if (this.budget < 0 || this.items.length >= 5000)
      throw Error('Review up to 5,000 differences and one million preview characters.');
    const index = this.items.length;
    this.items.push({ where, before, after, flags: [...extra, ...changedValues(before, after)] });
    return this.selected.has(index);
  }
  result(note: string, blob?: Blob): Result {
    if (
      this.job.chosen &&
      (!blob || !this.selected.size || [...this.selected].some((i) => !this.items[i]))
    )
      throw Error('Review the changes again.');
    if (blob && blob.size > 30000000) throw Error('Merged output exceeds 30 MB.');
    return { items: this.items, blob, note };
  }
  json(data: object, check: (raw: string) => unknown, note: string) {
    if (!this.job.chosen) return this.result(note);
    const raw = JSON.stringify({ ...data, id: this.job.id, name: this.job.name });
    check(raw);
    return this.result(note, new Blob([raw], { type: this.job.left.type }));
  }
}
