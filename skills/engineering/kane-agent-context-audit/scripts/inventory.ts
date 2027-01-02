import { lstat, readFile, readdir, realpath } from "node:fs/promises"
import { basename, dirname, join } from "node:path"
import { args, git, kind, outside, regular, save } from "./common"

const [dir, output] = args("inventory.ts ROOT [NEW_JSON]", 1, true)
const root = await realpath(dir)
const skip = new Set([".git", "node_modules", "vendor", "dist", "build", "coverage", ".venv", ".cache", ".next"])
const skipped: { path: string, reason: string }[] = []
const files: { path: string, kind: string, bytes: number, lines?: number, headerBytes?: number, sha256?: string }[] = []
type Block = { bytes: number, locations: { path: string, start: number, end: number }[] }
const blocks = new Map<string, Block>()
const fences = new Map<string, Block>()

async function hasGit(path: string): Promise<boolean> {
  if (await lstat(join(path, ".git")).catch(() => null)) return true
  return dirname(path) !== path && hasGit(dirname(path))
}

async function walk(dir: string, list: string[]) {
  const entries = await readdir(join(root, dir), { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (!dir || !["EACCES", "EPERM", "ENOENT", "ENOTDIR"].includes(error.code ?? "")) throw error
    skipped.push({ path: dir.slice(0, -1), reason: error.code ?? "unreadable" })
    return []
  })
  for (const entry of entries) {
    const path = dir + entry.name
    if (entry.isSymbolicLink()) skipped.push({ path, reason: "symlink" })
    else if (entry.isFile()) list.push(path)
    else if (entry.isDirectory() && !skip.has(entry.name)) await walk(path + "/", list)
    else skipped.push({ path, reason: "excluded" })
  }
  return list
}

function paragraphs(path: string, lines: string[], offset: number) {
  let start = offset
  let fence = ""
  function finish(end: number, collection = blocks) {
    if (end > start) {
      const text = lines.slice(start, end).join("\n")
      const bytes = Buffer.byteLength(text)
      const key = Bun.SHA256.hash(text, "hex")
      const item = collection.get(key) ?? { bytes, locations: [] }
      item.locations.push({ path, start: start + 1, end })
      collection.set(key, item)
    }
  }
  for (let i = offset; i < lines.length; i++) {
    const mark = lines[i].match(/^\s*(\x60{3,}|~{3,})(.*)$/)
    if (fence) {
      if (!mark || !mark[1].startsWith(fence) || mark[2].trim()) continue
      finish(i, fences)
      fence = ""
    } else if (mark && !(mark[1][0] === "`" && mark[2].includes("`"))) {
      finish(i)
      fence = mark[1]
    } else if (!lines[i].trim() || /^\s*#{1,6}\s/.test(lines[i])) {
      finish(i)
    } else continue
    start = i + 1
  }
  if (fence) skipped.push({ path, reason: "unclosed fence at line " + start })
  else finish(lines.length)
}

const repo = await hasGit(root)
const paths = repo
  ? (await git(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "."])).split("\0").filter(Boolean)
  : await walk("", [])
const unique = [...new Set(paths)].sort()
const packages = new Set(unique.filter(p => kind(p) === "skill").map(p => dirname(p)))
const supports = (path: string) => {
  for (let d = dirname(path); ; d = dirname(d)) {
    if (packages.has(d)) return true
    if (dirname(d) === d) return false
  }
}

for (const path of unique) {
  const role = kind(path) ?? (supports(path) ? "support" : null)
  if (!role) continue
  try {
    const { size } = await regular(root, path)
    const info = { path, kind: role, bytes: size }
    if (role === "support" || size > 2 * 1024 * 1024) {
      files.push(info)
      if (role !== "support") skipped.push({ path, reason: "above 2 MiB, size only" })
      continue
    }
    const data = await readFile(join(root, path))
    const raw = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(data)
    const lines = raw.split(/\r?\n/)
    const header = raw.match(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/)?.[0] ?? ""
    const offset = header ? header.trimEnd().split("\n").length : 0
    files.push({ ...info, lines: lines.length - Number(!lines.at(-1)), headerBytes: Buffer.byteLength(header), sha256: Bun.SHA256.hash(data, "hex") })
    if (role !== "metadata" && role !== "evaluation") paragraphs(path, lines, offset)
  } catch (err) {
    skipped.push({ path, reason: err instanceof Error ? err.message : String(err) })
  }
}

const repeats = [...blocks.values()].filter(b => b.locations.length > 1)
  .sort((a, b) => b.bytes * (b.locations.length - 1) - a.bytes * (a.locations.length - 1))
const totals: Record<string, { files: number, bytes: number }> = {}
for (const file of files) {
  const group = totals[file.kind] ??= { files: 0, bytes: 0 }
  group.files++
  group.bytes += file.bytes
}
const examples = [...fences.values()].sort((a, b) => b.bytes - a.bytes)
const result = { project: basename(root), source: repo ? "Git tracked + unignored" : "filesystem", totals, files, repeats, examples, skipped }
if (output) {
  await save(await outside(root, output), result)
  console.log(JSON.stringify({ totals, repeatedBlocks: repeats.length, skipped: skipped.length }))
} else console.log(JSON.stringify(result, null, 2))
