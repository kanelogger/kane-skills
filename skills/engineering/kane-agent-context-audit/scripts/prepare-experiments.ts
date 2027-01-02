import { createHash, randomInt, randomUUID } from "node:crypto"
import { lstat, mkdir, realpath, unlink, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { args, check, createDir, git, inside, kind, load, outside, save } from "./common"
import { digest, groups, scale, validate, type Edits, type Study } from "./study"

async function tree(root: string, head: string) {
  const entries = await git(root, ["ls-tree", "-rz", head])
  const files = new Map<string, string>()
  for (const line of entries.split("\0").filter(Boolean)) {
    const m = line.match(/^(100644|100755) blob ([a-f0-9]+)\t([^\r\n\t]+)$/)
    check(m, "Unsupported paths, symlinks or submodules in baseline")
    files.set(m[3], m[1] + " " + m[2])
  }
  return files
}

function blob(text: string, format: string) {
  return createHash(format).update("blob " + Buffer.byteLength(text) + "\0" + text).digest("hex")
}

async function newDocument(root: string, path: string, edits: Edits) {
  const parts = path.split("/")
  check(parts.every(p => p && p !== "." && p !== ".." && !/^(?:\.git|git~1)\.*$/i.test(p)) &&
    !/[\\:\x00-\x1f]/.test(path) && inside(root, join(root, path)), "Unsafe new path: " + path)
  check(["instruction", "rule", "reference", "document", "readme"].includes(kind(path) ?? "") &&
    /\.(?:md|mdc|markdown|mdx|rst|adoc|txt)$/i.test(path), "Expected a new instruction document: " + path)
  let current = ""
  for (const part of parts) {
    current = current ? current + "/" + part : part
    const info = await lstat(join(root, current)).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== "ENOENT") throw err
      return null
    })
    const ok = current === path ? !info : !Object.hasOwn(edits, current) && (!info || info.isDirectory())
    check(ok, "Conflicting file or symlink in new path: " + path)
  }
}

async function checkout(work: string, index: string, objects: string, head: string, omit: string[]) {
  await mkdir(join(work, ".git/info"), { recursive: true })
  await writeFile(join(work, ".git/info/attributes"), "* -text -crlf !eol -filter -ident -working-tree-encoding\n", { flag: "wx" })
  const opts = { index, objects }
  await git(work, ["read-tree", head], opts)
  try {
    if (omit.length) await git(work, ["update-index", "--force-remove", "--", ...omit], opts)
    await git(work, ["checkout-index", "--all"], opts)
  } finally {
    await unlink(index)
  }
}

const [dir, file, dest] = args("prepare-experiments.ts ROOT PLAN_JSON NEW_DIR", 3)
const root = await realpath(dir)
const plan = await load(file)
validate(plan)
check(!(await git(root, ["rev-parse", "--show-prefix"])).trim(), "Use the repository root")
check(!(await git(root, ["status", "--porcelain=v1", "--untracked-files=all"])), "Use a clean baseline, including untracked files")
const source = (await git(root, ["rev-parse", "HEAD"])).trim()
const objects = (await git(root, ["rev-parse", "--path-format=absolute", "--git-path", "objects"])).trimEnd()
const format = source.length === 40 ? "sha1" : "sha256"
const files = await tree(root, source)
const variants = groups(plan)
const seen = new Set<string>()
for (const edits of Object.values(variants)) {
  const signature = digest(Object.entries(edits).sort(([a], [b]) => a.localeCompare(b)))
  check(!seen.has(signature), "Identical variants")
  seen.add(signature)
  for (const [path, text] of Object.entries(edits)) {
    const entry = files.get(path)
    if (!entry) {
      check(text !== null, "Cannot remove an absent path: " + path)
      await newDocument(root, path, edits)
      continue
    }
    check(entry.startsWith("100644 ") && ["skill", "rule", "instruction", "document", "readme", "reference", "metadata"].includes(kind(path) ?? ""), "Expected a tracked instruction text: " + path)
    const original = await git(root, ["cat-file", "blob", entry.split(" ")[1]])
    check(!original.includes("\0") && original !== text, "Binary or unchanged candidate: " + path)
  }
}

const out = await createDir(await outside(root, dest))
const queue = plan.tasks.flatMap(t => Object.keys(variants).flatMap(group =>
  Array.from({ length: plan.repeats }, () => ({ task: t.id, group, id: randomUUID() }))))
for (let i = queue.length - 1; i > 0; i--) {
  const j = randomInt(i + 1)
  const item = queue[i]
  queue[i] = queue[j]
  queue[j] = item
}

const study: Study = { source, plan: { ...plan, ...scale(plan) }, runs: [] }
for (const row of queue) {
  const work = await createDir(join(out, row.id))
  const edits = variants[row.group]
  const expected = new Map(files)
  await git(work, ["init", "--quiet", "--template=", "--initial-branch=main", "--object-format=" + format])
  await checkout(work, join(out, "source.index"), objects, source, Object.keys(edits).filter(path => files.has(path)))
  for (const [path, text] of Object.entries(edits)) {
    if (text === null) {
      expected.delete(path)
      continue
    }
    const target = join(work, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, text, { flag: "wx" })
    expected.set(path, "100644 " + blob(text, format))
  }
  await git(work, ["add", "--force", "--", "."])
  await git(work, ["-c", "user.name=Baseline", "-c", "user.email=baseline@example.invalid", "commit", "-qm", "Baseline", "--allow-empty"])
  const head = (await git(work, ["rev-parse", "HEAD"])).trim()
  const actual = await tree(work, head)
  check(expected.size === actual.size && Array.from(expected).every(([path, entry]) => actual.get(path) === entry), "Unexpected snapshot drift, discard study")
  check(!(await git(work, ["status", "--porcelain"])), "Snapshot is dirty")
  study.runs.push({ ...row, head })
}
await save(join(out, "study.json"), study)
console.log(JSON.stringify({ source, runs: study.runs.length, ...scale(plan), manifest: digest(study) }))
