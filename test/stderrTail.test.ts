import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { StderrTail } from "../src/config/stderrTail.ts";

describe("StderrTail", () => {
  it("チャンクの途中で切れた行を次のチャンクとつなげる", () => {
    const tail = new StderrTail(10);
    tail.push("chapter_exe LWLibav");
    tail.push("AudioSource: failed\nnext");
    assert.deepEqual(tail.lines(), ["chapter_exe LWLibavAudioSource: failed", "next"]);
  });

  it("上限を超えた古い行を捨てる", () => {
    const tail = new StderrTail(2);
    tail.push("a\nb\nc\n");
    assert.deepEqual(tail.lines(), ["b", "c"]);
  });

  it("改行で終わっていない最後の行を含めても上限を超えない", () => {
    const tail = new StderrTail(2);
    tail.push("a\nb\nc");
    assert.deepEqual(tail.lines(), ["b", "c"]);
  });

  it("\\r と \\r\\n も行の区切りとして扱い, 空行は数えない", () => {
    const tail = new StderrTail(10);
    tail.push("index 99%\rindex 100%\r\n\n  \nError: exited with code 255\n");
    assert.deepEqual(tail.lines(), ["index 99%", "index 100%", "Error: exited with code 255"]);
  });

  it("ログ用の行には見出しと接頭辞を付ける", () => {
    const tail = new StderrTail(10);
    tail.push("x\ny\n");
    assert.deepEqual(tail.toLogLines(), ["[stderr] last 2 lines:", "[stderr] x", "[stderr] y"]);
  });
});
