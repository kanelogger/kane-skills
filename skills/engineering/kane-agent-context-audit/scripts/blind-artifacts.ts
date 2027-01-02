import { randomUUID } from "node:crypto"
import { realpath, unlink } from "node:fs/promises"
import { join } from "node:path"
import { args, check, createDir, git, outside, save } from "./common"
import { digest, study } from "./study"

const [dir, dest] = args("blind-artifacts.ts STUDY_DIR NEW_DIR", 2)
const root = await realpath(dir)
const data = await study(root)
const out = await createDir(await outside(root, dest))
const key: Record<string, string> = {}
const samples: { id: string, task: string, diff: string }[] = []
for (const run of data.runs) {
  const path = join(root, run.id)
  check(await realpath(join(path, ".git")) === join(path, ".git"), "Unexpected repository link")
  const index = join(out, "index")
  await git(path, ["read-tree", run.head], { index })
  let raw: string
  try {
    await git(path, ["add", "-A", "--", "."], { index })
    raw = await git(path, ["diff", "--cached", "--no-color", "--no-ext-diff", "--no-textconv", "--no-renames", run.head, "--"], { index })
  } finally {
    await unlink(index)
  }
  check(!/^Binary files |^(new|old|deleted) (file )?mode (120000|160000)/m.test(raw) && !raw.includes("\0"), "Binary or symlink output needs separate review")
  const diff = raw.replace(/^index [0-9a-f]+\.\.[0-9a-f]+(?: \d+)?\n/gm, "")
    .replaceAll(root, "[workspace]").replaceAll(run.id, "[run]")
    .replace(/(?<![a-f0-9])[a-f0-9]{7,64}(?![a-f0-9])/gi, value =>
      [run.head, data.source].some(hash => hash.startsWith(value.toLowerCase())) ? "[baseline]" : value)
  const id = randomUUID()
  samples.push({ id, task: run.task, diff })
  key[id] = run.id
}
samples.sort((a, b) => a.id.localeCompare(b.id))
await save(join(out, "blind.json"), samples)
const bundle = { manifest: digest(data), samples: digest(samples), key }
await save(join(out, "private.json"), bundle)
console.log(JSON.stringify({ samples: samples.length, empty: samples.filter(s => !s.diff).length, reviewBeforeSharing: true, bundle: digest(bundle) }))
