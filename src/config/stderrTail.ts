/** ログに出すときの各行の接頭辞. Loki では `|= "[stderr]"` で絞り込める. */
const PREFIX = "[stderr] ";

/**
 * 子プロセスの stderr のうち, 末尾の行を保持する.
 *
 * jlse の stderr は進捗の計算に使うだけでログには出していないため,
 * エンコードが失敗したときに原因を残す目的でこれを使う.
 * 空行は数えない. 改行は \n, \r\n, \r のいずれも行の区切りとして扱う.
 */
export class StderrTail {
  readonly #maxLines: number;
  #lines: string[] = [];
  /** 改行で終わっていない最後の行. 次のチャンクと連結する. */
  #partial = "";

  /** @param maxLines 保持する行数の上限 */
  constructor(maxLines: number) {
    this.#maxLines = maxLines;
  }

  /** stderr の data イベントで受け取ったチャンクを追加する. */
  push(chunk: string): void {
    const parts = (this.#partial + chunk).split(/\r\n|\r|\n/);
    this.#partial = parts.pop() ?? "";
    for (const line of parts) {
      if (line.trim() === "") {
        continue;
      }
      this.#lines.push(line);
      if (this.#lines.length > this.#maxLines) {
        this.#lines.shift();
      }
    }
  }

  /** 保持している末尾の行. 改行で終わっていない最後の行も含む. */
  lines(): string[] {
    const lines = this.#partial.trim() === "" ? this.#lines : [...this.#lines, this.#partial];
    return lines.slice(-this.#maxLines);
  }

  /** ログに出す行. 見出しの行と, 接頭辞を付けた末尾の行を返す. */
  toLogLines(): string[] {
    const lines = this.lines();
    return [
      `${PREFIX}last ${lines.length} lines:`,
      ...lines.map((line) => PREFIX + line),
    ];
  }
}
