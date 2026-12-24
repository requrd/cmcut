import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { OutputTail } from "../src/config/outputTail.ts";

describe("OutputTail", () => {
  it("チャンクの途中で切れた行を次のチャンクとつなげる", () => {
    const tail = new OutputTail("stderr", 10);
    tail.push("chapter_exe LWLibav");
    tail.push("AudioSource: failed\nnext");
    assert.deepEqual(tail.lines(), ["chapter_exe LWLibavAudioSource: failed", "next"]);
  });

  it("上限を超えた古い行を捨てる", () => {
    const tail = new OutputTail("stderr", 2);
    tail.push("a\nb\nc\n");
    assert.deepEqual(tail.lines(), ["b", "c"]);
  });

  it("改行で終わっていない最後の行を含めても上限を超えない", () => {
    const tail = new OutputTail("stderr", 2);
    tail.push("a\nb\nc");
    assert.deepEqual(tail.lines(), ["b", "c"]);
  });

  it("\\r と \\r\\n も行の区切りとして扱い, 空行は数えない", () => {
    const tail = new OutputTail("stderr", 10);
    tail.push("index 99%\rindex 100%\r\n\n  \nError: exited with code 255\n");
    assert.deepEqual(tail.lines(), ["index 99%", "index 100%", "Error: exited with code 255"]);
  });

  it("ログには見出しと接頭辞を付け, 1 つの文字列にまとめる", () => {
    const tail = new OutputTail("stderr", 10);
    tail.push("x\ny\n");
    assert.equal(tail.toLog(), "[stderr] last 2 lines:\n[stderr] x\n[stderr] y");
  });

  it("接頭辞に出力の名前を使う", () => {
    const tail = new OutputTail("stdout", 10);
    tail.push("x\n");
    assert.equal(tail.toLog(), "[stdout] last 1 lines:\n[stdout] x");
  });
});
