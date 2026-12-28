declare module 'fast-formula-parser' {
  interface Ref {
    sheet?: string;
    row: number;
    col: number;
  }
  interface Range {
    sheet?: string;
    from: { row: number; col: number };
    to: { row: number; col: number };
  }
  interface Config {
    functions?: Record<string, (...args: unknown[]) => unknown>;
    onCell?: (ref: Ref) => unknown;
    onRange?: (ref: Range) => unknown[][];
    onVariable?: (name: string, sheet: string) => Ref | Range | null;
  }
  export default class FormulaParser {
    constructor(config?: Config);
    supportedFunctions(): string[];
    functions: Record<string, (...args: unknown[]) => unknown>;
    parse(formula: string, position: Ref, allowArray?: boolean): unknown;
    static FormulaError: { new (message: string): Error; VALUE: Error; REF: Error; NAME: Error };
  }
}
