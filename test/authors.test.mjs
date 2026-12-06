import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { authorLog, authorProblems } from "../scripts/check-public.mjs";

const GOOD = ["design-digest", "noreply@users.noreply.github.com"];
const REPO_ACCOUNT = ["mengmikeli", "meng.mike.li@gmail.com"];

function run(repo, args, identity = GOOD) {
  execFileSync("git", args, {
    cwd: repo,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: identity[0],
      GIT_AUTHOR_EMAIL: identity[1],
      GIT_COMMITTER_NAME: identity[0],
      GIT_COMMITTER_EMAIL: identity[1],
    },
    stdio: "pipe",
  });
}

function init() {
  const dir = mkdtempSync(join(tmpdir(), "dd-authors-"));
  run(dir, ["init", "-b", "main"]);
  run(dir, ["config", "user.name", GOOD[0]]);
  run(dir, ["config", "user.email", GOOD[1]]);
  run(dir, ["config", "commit.gpgsign", "false"]);
  return dir;
}

function commit(dir, name, identity = GOOD) {
  writeFileSync(join(dir, `${name}.txt`), `${name}\n`);
  run(dir, ["add", `${name}.txt`]);
  run(dir, ["commit", "-m", name], identity);
}

function merge(dir, branch, identity) {
  run(dir, ["merge", "--no-ff", "-m", `merge ${branch}`, branch], identity);
}

function authorsOf(dir, eventName) {
  return authorLog(dir, eventName).split("\n").filter(Boolean);
}

test("a pull_request merge by the repo account is not one of the branch commits", () => {
  const dir = init();
  try {
    commit(dir, "root");
    run(dir, ["checkout", "-b", "feature"]);
    commit(dir, "feature");
    run(dir, ["checkout", "main"]);
    merge(dir, "feature", REPO_ACCOUNT);
    assert.deepEqual(authorProblems(authorLog(dir, "pull_request")), []);
    assert.deepEqual(authorsOf(dir, "pull_request"), [`${GOOD[0]}\t${GOOD[1]}`]);
    const pushed = authorProblems(authorLog(dir, "push"));
    assert.equal(pushed.length, 1);
    assert.match(pushed[0], /mengmikeli/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("two synthetic merges on a stacked pull request are both outside the branch history", () => {
  const dir = init();
  try {
    commit(dir, "root");
    run(dir, ["checkout", "-b", "parent"]);
    commit(dir, "parent");
    run(dir, ["checkout", "main"]);
    merge(dir, "parent", REPO_ACCOUNT);
    run(dir, ["checkout", "-b", "child", "parent"]);
    commit(dir, "child");
    run(dir, ["checkout", "main"]);
    merge(dir, "child", REPO_ACCOUNT);
    const merges = execFileSync("git", ["rev-list", "--merges", "--count", "HEAD"], { cwd: dir, encoding: "utf8" }).trim();
    assert.equal(merges, "2");
    assert.deepEqual(authorsOf(dir, "pull_request"), [`${GOOD[0]}\t${GOOD[1]}`]);
    assert.deepEqual(authorProblems(authorLog(dir, "pull_request")), []);
    const pushed = authorProblems(authorLog(dir, "push")) || [];
    assert.equal(pushed.length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a non-merge commit with the wrong author still fails on pull_request", () => {
  const dir = init();
  try {
    commit(dir, "root");
    run(dir, ["checkout", "-b", "feature"]);
    commit(dir, "bad", REPO_ACCOUNT);
    run(dir, ["checkout", "main"]);
    merge(dir, "feature", REPO_ACCOUNT);
    const lines = authorsOf(dir, "pull_request");
    assert.deepEqual(lines, [`${REPO_ACCOUNT[0]}\t${REPO_ACCOUNT[1]}`]);
    const problems = authorProblems(lines.join("\n"));
    assert.equal(problems.length, 1);
    assert.match(problems[0], /mengmikeli/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
