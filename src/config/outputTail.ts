/**
 * 子プロセスの stdout または stderr のうち, 末尾の行を保持する.
 *
 * 子プロセスの出力はそのままではログに残らないため,
 * エンコードの経過や失敗の原因を残す目的でこれを使う.
 * 空行は数えない. 改行は \n, \r\n, \r のいずれも行の区切りとして扱う.
 */
export class OutputTail {
  /** ログに出すときの各行の接頭辞. Loki では `|= "[stderr]"` のように絞り込める. */
  readonly #prefix: string;
  readonly #maxLines: number;
  #lines: string[] = [];
  /** 改行で終わっていない最後の行. 次のチャンクと連結する. */
  #partial = "";

  /**
   * @param name 接頭辞に使う出力の名前
   * @param maxLines 保持する行数の上限
   */
  constructor(name: "stdout" | "stderr", maxLines: number) {
    this.#prefix = `[${name}] `;
    this.#maxLines = maxLines;
  }

  /** data イベントで受け取ったチャンクを追加する. */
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

  /**
   * ログに出す文字列. 見出しの行と, 接頭辞を付けた末尾の行を改行でつなげる.
   * 1 行ずつ出すと Loki で順序が入れ替わるため, 1 回で出力できるようにまとめて返す.
   */
  toLog(): string {
    const lines = this.lines();
    return [
      `${this.#prefix}last ${lines.length} lines:`,
      ...lines.map((line) => this.#prefix + line),
    ].join("\n");
  }
}
