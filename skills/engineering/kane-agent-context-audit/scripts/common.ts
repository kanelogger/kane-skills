import { execFile } from "node:child_process"
import { lstat, mkdir, readFile, realpath, writeFile } from "node:fs/promises"
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path"
import { promisify } from "node:util"

const exec = promisify(execFile)

export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message)
}

export function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

export function args(usage: string, count: number, optional = false) {
  const values = process.argv.slice(2)
  check(values.length === count || (optional && values.length === count + 1), usage)
  return values
}

type GitOptions = { index?: string, objects?: string }

export async function git(cwd: string, cmd: string[], { index, objects }: GitOptions = {}) {
  const env = {
    PATH: process.env.PATH, LC_ALL: "C", GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null", GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0",
    ...(index && { GIT_INDEX_FILE: index }),
    ...(objects && { GIT_ALTERNATE_OBJECT_DIRECTORIES: JSON.stringify(objects) })
  }
  const flags = ["-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", "-c", "core.quotePath=false"]
  const { stdout } = await exec("git", [...flags, ...cmd], { cwd, env, encoding: "buffer", maxBuffer: 64 * 1024 * 1024 })
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(stdout)
  } catch {
    throw new Error("Non-UTF-8 Git output needs separate review")
  }
}

export function inside(root: string, path: string) {
  const rel = relative(root, path)
  return !isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep)
}

export async function regular(root: string, path: string) {
  const full = resolve(root, path)
  check(inside(root, full) && await realpath(full) === full, "Unsafe path or symlink: " + path)
  const info = await lstat(full)
  check(info.isFile(), "Not a regular file: " + path)
  return info
}

export async function outside(root: string, output: string) {
  const path = join(await realpath(dirname(resolve(output))), basename(resolve(output)))
  check(!inside(root, path), "Choose a new output outside the target directory")
  return path
}

export async function createDir(path: string) {
  await mkdir(path, { mode: 0o700 })
  return realpath(path)
}

export async function load(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, "utf8"))
}

export async function save(path: string, data: unknown) {
  await writeFile(path, JSON.stringify(data, null, 2) + "\n", { flag: "wx", mode: 0o600 })
}

export function kind(path: string) {
  const file = basename(path)
  if (/^(?:AGENTS(?:\.override)?|CLAUDE(?:\.local)?|GEMINI|QWEN|CONVENTIONS)\.md$/i.test(file)) return "instruction"
  if (/^(?:\.cursorrules|\.windsurfrules|\.clinerules|\.aider\.conf\.yml|copilot-instructions\.md)$/i.test(file) ||
    /\.(?:mdc|instructions\.md|agent\.md|prompt\.md)$/i.test(file) ||
    /(?:^|\/)\.(?:agents|gemini)\/(?:rules|workflows)\/.*\.(?:md|txt|mdx|ya?ml)$/i.test(path) ||
    /(?:^|\/)(?:\.cursor|\.claude|\.github|\.windsurf|\.roo|\.clinerules)\/(?:rules[^/]*|agents|commands|prompts|instructions)\/.*\.(md|txt|mdx|ya?ml)$/i.test(path)) return "rule"
  if (/^SKILL\.md$/i.test(file)) return "skill"
  if (/(?:^|\/)evals\/.*\.json$/i.test(path)) return "evaluation"
  if (/(?:^|\/)agents\/openai\.ya?ml$/.test(path) || /^skill\.manifest\.ya?ml$/.test(file)) return "metadata"
  if (/\.tmpl$/i.test(file)) return "template"
  if (/\.(?:md|mdx|markdown|rst|adoc|txt)$/i.test(file)) {
    if (/^readme(?:[.-]|$)/i.test(file)) return "readme"
    if (/(?:^|\/)(?:references|knowledge|prompt|prompts)\//.test(path)) return "reference"
    if (/(?:^|\/)(?:examples|evals|assets)\//.test(path)) return "example"
    return "document"
  }
  return null
}
