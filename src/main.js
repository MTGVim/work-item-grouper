#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const readline = require("node:readline/promises");
const { stdin: input, stdout: output } = require("node:process");

const projectRoot = path.resolve(__dirname, "..");
const srcDir = __dirname;

function listRawFiles() {
  return fs
    .readdirSync(projectRoot)
    .filter((name) => name.endsWith(".raw"))
    .sort((a, b) => a.localeCompare(b, "ko"));
}

function commandExists(command) {
  try {
    const result = spawn("which", [command], { stdio: "ignore" });
    return new Promise((resolve) => {
      result.on("close", (code) => resolve(code === 0));
      result.on("error", () => resolve(false));
    });
  } catch {
    return Promise.resolve(false);
  }
}

async function selectRawFile(rl) {
  const rawFiles = listRawFiles();
  if (rawFiles.length === 0) {
    throw new Error("No .raw files found in the current directory");
  }

  if (rawFiles.length === 1) {
    const only = rawFiles[0];
    const answer = (await rl.question(`Use ${only}? [Y/n] `)).trim().toLowerCase();
    if (answer === "" || answer === "y" || answer === "yes") {
      return only;
    }
  }

  console.log("Select a raw file:");
  rawFiles.forEach((name, index) => {
    console.log(`${index + 1}. ${name}`);
  });

  while (true) {
    const answer = (await rl.question("Enter a number: ")).trim();
    const selectedIndex = Number.parseInt(answer, 10);
    if (Number.isInteger(selectedIndex) && selectedIndex >= 1 && selectedIndex <= rawFiles.length) {
      return rawFiles[selectedIndex - 1];
    }
    console.log("Invalid selection");
  }
}

async function selectAgent(rl) {
  const options = [
    { key: "codex", label: "Codex", command: "codex" },
    { key: "claude", label: "Claude Code", command: "claude" },
  ];

  const availability = await Promise.all(options.map((option) => commandExists(option.command)));
  const availableOptions = options.filter((_, index) => availability[index]);

  if (availableOptions.length === 0) {
    throw new Error("Neither codex nor claude is installed");
  }

  if (availableOptions.length === 1) {
    return availableOptions[0];
  }

  console.log("Select an agent:");
  availableOptions.forEach((option, index) => {
    console.log(`${index + 1}. ${option.label}`);
  });

  while (true) {
    const answer = (await rl.question("Enter a number: ")).trim();
    const selectedIndex = Number.parseInt(answer, 10);
    if (
      Number.isInteger(selectedIndex) &&
      selectedIndex >= 1 &&
      selectedIndex <= availableOptions.length
    ) {
      return availableOptions[selectedIndex - 1];
    }
    console.log("Invalid selection");
  }
}

function buildPrompt(rawFile) {
  const baseName = path.basename(rawFile, path.extname(rawFile));
  const groupedFile = path.join("output", `${baseName}.grouped.json`);
  const normalizedFile = path.join("output", `${baseName}.normalized.json`);
  const reviewFile = path.join("output", `${baseName}.review.md`);
  const helperScriptFile = path.join("output", `${baseName}.grouping.js`);

  return [
    "이 디렉토리는 raw 작업 목록 파일을 grouped JSON 결과로 만드는 용도다.",
    `입력 파일은 ${rawFile} 를 사용한다.`,
    `최종 결과 파일은 ${groupedFile} 으로 저장한다.`,
    `먼저 src/normalize-work-items.js 를 실행해 raw 파일을 ${normalizedFile} 로 만든다.`,
    "그다음 src/grouping-prompt.md 를 그룹핑 기준 문서로 사용한다.",
    "최종 JSON에는 groups 와 ungrouped 안에 각 항목의 id, title, tags, raw 원본 정보를 유지한다.",
    `review 결과는 ${reviewFile} 같은 형태로 output 디렉토리 아래에 둔다.`,
    `전용 그룹 정의나 보조 스크립트가 필요하면 ${helperScriptFile} 같은 형태로 output 디렉토리 아래에 둔다.`,
    "normalized, review, grouped, grouping helper 같은 생성 파일은 모두 output 디렉토리 아래에 둔다.",
    "작업이 끝나면 결과 JSON이 전체 항목을 빠짐없이 1번씩만 포함하는지 검증한다.",
    "애매한 점이 있으면 임의로 단정하지 말고 먼저 물어본다.",
  ].join("\n");
}

function launchAgent(agent, prompt) {
  const child = spawn(agent.command, [prompt], {
    cwd: projectRoot,
    stdio: "inherit",
  });

  child.on("error", (error) => {
    console.error(`Failed to launch ${agent.label}: ${error.message}`);
    process.exit(1);
  });

  child.on("exit", (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 0);
  });
}

async function main() {
  const rl = readline.createInterface({ input, output });

  try {
    const normalizeScriptPath = path.join(srcDir, "normalize-work-items.js");
    const groupingPromptPath = path.join(srcDir, "grouping-prompt.md");
    if (!fs.existsSync(normalizeScriptPath)) {
      throw new Error("Missing src/normalize-work-items.js");
    }
    if (!fs.existsSync(groupingPromptPath)) {
      throw new Error("Missing src/grouping-prompt.md");
    }

    const rawFile = process.argv[2] || (await selectRawFile(rl));
    const rawPath = path.resolve(projectRoot, rawFile);
    if (!fs.existsSync(rawPath)) {
      throw new Error(`Missing raw input: ${rawFile}`);
    }

    const agent = await selectAgent(rl);
    rl.close();

    const prompt = buildPrompt(rawFile);
    console.log(`Launching ${agent.label} with ${rawFile}`);
    launchAgent(agent, prompt);
  } catch (error) {
    rl.close();
    throw error;
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
