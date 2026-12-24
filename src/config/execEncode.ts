// ref. https://github.com/plife18/docker-epgstation/blob/main/epgstation/config/enc_vaapi.js
import { spawn } from "child_process";
import type { SpawnOptions } from "node:child_process";
import { stat } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";
import { parseArgs, type ParseArgsConfig } from "node:util";
import { getDuration } from "./getDuration.ts";
import { getenv } from "./getenv.ts";
import { OutputTail } from "./outputTail.ts";
import type { Progress } from "./Progress.ts";
import { updateProgress } from "./updateProgress.ts";

/** ログに出す stdout, stderr それぞれの行数 */
const TAIL_LINES = 50;
/** 終了後, 残りの出力を読み切るまで待つ時間の上限 (ms) */
const DRAIN_TIMEOUT_MS = 3000;

/**
 * bashよりコマンド、引数を発行してエンコードを実行する.
 *
 * @async
 * @param {string} command 実行するコマンドのパス
 * @param {string[]} args 引数リスト
 * @returns {Promise<void>}
 */
async function encode(command: string, args: string[]) {
  let progress: Progress = {
    total_num: 0,
    now_num: 0,
    avisynth_flag: false,
    percent: 0,
    log_updated: false,
    log: "",
    // 進捗計算のために動画の長さを取得
    duration: await getDuration(getenv("INPUT")),
    steps: 4,
    step: 0,
  };
  const env = Object.create(process.env);
  env.HOME = "/root";
  const config: ParseArgsConfig = { options: { debug: { type: "boolean" } } };
  const { values, positionals } = parseArgs(config);
  const options: SpawnOptions = values.debug ? { stdio: "inherit", env: env } : { env: env };
  const child = spawn(command, args, options);
  const stdoutTail = new OutputTail("stdout", TAIL_LINES);
  const stderrTail = new OutputTail("stderr", TAIL_LINES);
  const logStderrTail = () => {
    console.error(stderrTail.toLog());
  };
  // exit の時点では出力を読み切っていないことがある.
  // キャンセル時は孫プロセスがパイプを掴んだまま残りうるので, close を待つ時間に上限を設ける
  const closed = new Promise<void>((resolve) => child.once("close", () => resolve()));

  /**
   * エンコード進捗表示用に標準出力に進捗情報を吐き出す
   * 出力する JSON
   * {"type":"progress","percent": 0.8, "log": "view log" }
   */
  if (child.stderr) {
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (data) => {
      stderrTail.push(String(data));
      let lines = String(data).split("\n");
      for (const line of lines) {
        progress = updateProgress(line, progress);
      }
    });
  }

  // 自分の stdout は EPGStation が進捗として読むため, 子の stdout は終了時に stderr へ出す
  if (child.stdout) {
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (data) => {
      stdoutTail.push(String(data));
    });
  }

  child.on("error", (err) => {
    console.error(err);
    throw err;
  });

  process.on("SIGINT", () => {
    child.kill("SIGINT");
  });

  child.on("exit", async (code) => {
    await Promise.race([closed, setTimeout(DRAIN_TIMEOUT_MS, undefined, { ref: false })]);
    console.error("Exited with code: " + String(code));
    if (stdoutTail.lines().length > 0) {
      console.error(stdoutTail.toLog());
    }
    if (code !== 0) {
      logStderrTail();
    }
    const output = getenv("OUTPUT");
    console.error("Output: " + output);
    try {
      const st = await stat(output);
      console.error(st.size);
      if (st.size < 100 * 1024 * 1024) {
        console.error("File site too small (< 100MB). Raising error");
        throw new Error("1");
      }
    } catch (e: any) {
      // 終了コードが 0 でも出力が無い・小さいときは失敗なので, ここで stderr を出す
      if (code === 0) {
        logStderrTail();
      }
      if (e.message === "1") {
        throw e;
      } else {
        throw new Error("File is not found. May be ffmpeg process not started.");
      }
    }
  });
}

export { encode };
