import { afterAll, expect, test } from "bun:test"
import { chmod, mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { git, save } from "../common"
import type { Plan, Study } from "../study"

const tmp = await mkdtemp(join(tmpdir(), "audit suite "))
afterAll(async () => rm(tmp, { recursive: true, force: true }))

async function run(name: string, ...args: string[]) {
  const child = Bun.spawn([process.execPath, join(import.meta.dir, "..", name + ".ts"), ...args], { cwd: tmp, stdout: "pipe", stderr: "pipe" })
  const [code, out, err] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()])
  if (code) throw new Error(err)
  return JSON.parse(out)
}

async function project() {
  const path = await mkdtemp(join(tmp, "project "))
  await git(path, ["init", "-q", "--template="])
  await writeFile(join(path, "AGENTS.md"), "Keep boundaries\nGeneral instructions\n")
  await writeFile(join(path, "main.ts"), "export const n = 1\n")
  await git(path, ["add", "."])
  await git(path, ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "Fixture"])
  return path
}

const plan: Plan = {
  settings: "Offline synthetic test", margin: 2, repeats: 3,
  tasks: [{ id: "change", prompt: "Return two", rubric: "Simple implementation", probes: "n equals 2" }],
  B: { "AGENTS.md": "Keep boundaries\n" }, C: { "AGENTS.md": null }
}

test("inventory distinguishes bytes from frontmatter, skips links, secrets, fenced examples and ignored files", async () => {
  const root = await project()
  const file = "---\r\nname: 词\r\n---\r\n"
  await writeFile(join(root, "SKILL.md"), file + "# Example\n\n重复段落\n\n~~~\n重复段落\n~~~")
  await writeFile(join(root, ".gitignore"), "ignored.md\n")
  await writeFile(join(root, "ignored.md"), "ignore me")
  await mkdir(join(root, ".cursor/rules"), { recursive: true })
  await writeFile(join(root, ".cursor/rules/demo.mdc"), "重复段落\n")
  await symlink(join(root, "AGENTS.md"), join(root, "link.md"))
  const out = await run("inventory", root)
  expect(out.totals.instruction.files).toBe(1)
  expect(out.totals.rule.bytes).toBe(13)
  expect(out.files.find((x: {path: string}) => x.path === "SKILL.md").headerBytes).toBe(Buffer.byteLength(file))
  expect(out.repeats[0].locations).toHaveLength(2)
  expect(out.examples[0].locations).toEqual([{ path: "SKILL.md", start: 9, end: 9 }])
  expect(out.skipped[0].path).toBe("link.md")
  expect(JSON.stringify(out)).not.toMatch(/ignored\.md|重复段落|Keep boundaries/)
  await expect(run("inventory", root, join(root, "out.json"))).rejects.toThrow("outside")
  const result = join(tmp, "inventory.json")
  await run("inventory", root, result)
  await expect(run("inventory", root, result)).rejects.toThrow("EEXIST")
})

test("non-Git tree includes hidden instructions and reports omitted dependencies", async () => {
  const dir = await mkdtemp(join(tmp, "plain "))
  await mkdir(join(dir, "node_modules"))
  await writeFile(join(dir, ".cursorrules"), "text")
  const data = await run("inventory", dir)
  expect(data.totals.rule.files).toBe(1)
  expect(data.skipped[0].path).toBe("node_modules")
})

test("inventory keeps prose after inline backticks and separates agent rules from CI", async () => {
  const dir = await mkdtemp(join(tmp, "rules "))
  for (const name of [".agents/rules", ".agents/workflows", ".gemini/rules", ".github/workflows"]) {
    await mkdir(join(dir, name), { recursive: true })
    await writeFile(join(dir, name, "example.md"), "Read this rule\n")
  }
  await writeFile(join(dir, "AGENTS.md"), "```foo``` is inline\n\nRead this rule\n\n~~~`info`\nexample\n~~~~\n")
  const data = await run("inventory", dir)
  expect(data.skipped).toEqual([])
  expect(data.totals.rule.files).toBe(3)
  expect(data.totals.document.files).toBe(1)
  expect(data.repeats[0].locations).toHaveLength(5)
  expect(data.examples[0].locations).toEqual([{ path: "AGENTS.md", start: 6, end: 6 }])
})

test.skipIf(process.getuid?.() === 0 || process.platform === "win32")("unreadable subtrees do not hide readable siblings", async () => {
  const dir = await mkdtemp(join(tmp, "permissions "))
  const child = join(dir, "private")
  await mkdir(child)
  await writeFile(join(dir, "SKILL.md"), "Readable")
  await chmod(child, 0)
  try {
    const data = await run("inventory", dir)
    expect(data.totals.skill.files).toBe(1)
    expect(data.skipped).toMatchObject([{ path: "private", reason: expect.stringMatching(/EACCES|EPERM/) }])
  } finally {
    await chmod(child, 0o700)
  }
})

test("preparation rejects dirty sources, code edits, duplicate treatments and outputs in source", async () => {
  const root = await project()
  async function prepare(p: Plan, out = join(tmp, "invalid")) {
    const file = join(tmp, "invalid-plan.json")
    await writeFile(file, JSON.stringify(p))
    return run("prepare-experiments", root, file, out)
  }
  await expect(prepare({ ...plan, B: { "main.ts": "other" } })).rejects.toThrow("tracked instruction")
  await expect(prepare({ ...plan, C: plan.B })).rejects.toThrow("Identical")
  await expect(prepare(plan, join(root, "in"))).rejects.toThrow("outside")
  await mkdir(join(root, ".git/info"), { recursive: true })
  await writeFile(join(root, ".git/info/exclude"), "ignored\n")
  await mkdir(join(root, "ignored"))
  await symlink(tmp, join(root, "ignored/link"))
  await writeFile(join(root, "ignored/file.md"), "private")
  for (const path of ["../new.md", "/new.md", "C:/new.md", "a\\b.md", "a/./b.md", "a//b.md",
    ".git/info/x.md", "docs/.GiT/x.md", "ignored/link/a.md", "ignored/file.md", "main.ts/x.md", "new.ts"]) {
    await expect(prepare({ ...plan, B: { [path]: "example" } })).rejects.toThrow(/path|candidate|instruction/i)
  }
  await expect(prepare({ ...plan, B: { "docs/missing.md": null } })).rejects.toThrow(/missing|absent/i)
  await expect(prepare({ ...plan, B: { "file.md": "text", "file.md/sub.md": "more" } })).rejects.toThrow(/path/i)
  for (const limits of [{ judgeMax: 50 }, { judgeMax: 50, probeMax: 60 }, { judgeMax: -1, probeMax: 101 },
    { judgeMax: 40.5, probeMax: 59.5 }, { judgeMax: 100, probeMax: 0 }]) {
    await expect(prepare({ ...plan, ...limits })).rejects.toThrow("judgeMax and probeMax")
  }
  await writeFile(join(root, "untracked.md"), "new")
  await expect(prepare(plan)).rejects.toThrow("clean baseline")
})

test("a variant may split guidance into a new document without exposing other groups or history", async () => {
  const root = await project()
  const dir = await mkdtemp(join(tmp, "variants "))
  const file = join(dir, "plan.json")
  const study = join(dir, "study")
  const added = "docs/导出规则.md"
  const edits = { "AGENTS.md": "Read " + added, [added]: "General instructions\n" }
  await save(file, { ...plan, B: edits })
  await run("prepare-experiments", root, file, study)
  const data: Study = await Bun.file(join(study, "study.json")).json()
  for (const r of data.runs) {
    const copy = join(study, r.id)
    expect(await readFile(join(copy, added), "utf8").catch(() => null)).toBe(r.group === "B" ? edits[added] : null)
    expect(await git(copy, ["status", "--porcelain"])).toBe("")
    expect(await git(copy, ["ls-tree", "HEAD", "main.ts"])).toBe(await git(root, ["ls-tree", "HEAD", "main.ts"]))
    if (r.group !== "A") await expect(git(copy, ["cat-file", "-e", data.source])).rejects.toThrow()
  }
  expect(await git(root, ["status", "--porcelain"])).toBe("")
}, 30000)

for (const mode of ["attributes", "fileMode"]) test("snapshots preserve HEAD bytes and modes with " + mode, async () => {
  const root = await project()
  const dir = await mkdtemp(join(tmp, "modes "))
  const file = join(dir, "plan.json")
  const study = join(dir, "study")
  const content = "Keep boundaries\r\n"
  if (mode === "attributes") {
    await writeFile(join(root, ".gitattributes"), "* text=auto\n*.md text eol=lf\n*.ts text eol=crlf\n")
    await git(root, ["add", ".gitattributes"])
    await git(root, ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "Attributes"])
    await writeFile(join(root, "main.ts"), "export const n = 1\r\n")
    await git(root, ["add", "main.ts"])
  } else {
    await git(root, ["config", "core.fileMode", "false"])
    await chmod(join(root, "main.ts"), 0o755)
  }
  expect(await git(root, ["status", "--porcelain"])).toBe("")
  await save(file, { ...plan, B: { "AGENTS.md": content }, C: undefined })
  await run("prepare-experiments", root, file, study)
  const data: Study = await Bun.file(join(study, "study.json")).json()
  for (const r of data.runs) {
    const copy = join(study, r.id)
    expect(await git(copy, ["status", "--porcelain"])).toBe("")
    expect(await readFile(join(copy, "main.ts"), "utf8")).toBe("export const n = 1\n")
    expect((await stat(join(copy, "main.ts"))).mode & 0o111).toBe(0)
    if (r.group === "B") {
      expect(await readFile(join(copy, "AGENTS.md"), "utf8")).toBe(content)
      expect(await git(copy, ["show", "HEAD:AGENTS.md"])).toBe(content)
    }
  }
  const receipt = await run("blind-artifacts", study, join(dir, "bundle"))
  expect(receipt.empty).toBe(6)
}, 30000)

test("three isolated groups, nine runs, blinded artifacts, medians, vetoes and incomplete data", async () => {
  const root = await project()
  const file = join(tmp, "plan.json")
  const study = join(tmp, "study")
  const bundle = join(tmp, "bundle")
  await save(file, plan)
  const receipt = await run("prepare-experiments", root, file, study)
  const data: Study = await Bun.file(join(study, "study.json")).json()
  expect(data.runs.length).toBe(9)
  expect(data.plan).toMatchObject({ judgeMax: 40, probeMax: 60 })
  const obs: Record<string, {probe: number, integrity: string, risk: boolean}> = {}
  for (const r of data.runs) {
    const dir = join(study, r.id)
    expect((await git(dir, ["rev-list", "--count", "HEAD"])).trim()).toBe("1")
    expect(await git(dir, ["status", "--porcelain"])).toBe("")
    expect((await git(dir, ["remote"]))).toBe("")
    const text = await readFile(join(dir, "AGENTS.md"), "utf8").catch(() => null)
    expect(text).toBe(r.group === "A" ? "Keep boundaries\nGeneral instructions\n" : r.group === "B" ? "Keep boundaries\n" : null)
    await writeFile(join(dir, "main.ts"), "export const n = 2\n")
    await writeFile(join(dir, "new.txt"), "new result\n")
    const row = { probe: r.group === "C" ? 50 : 60, integrity: "clean", risk: false, covered: true, firstPass: true, tokens: null, calls: 1, seconds: 2, rework: 0 }
    obs[r.id] = row
  }
  const blind = await run("blind-artifacts", study, bundle)
  const samples: {id: string, diff: string}[] = await Bun.file(join(bundle, "blind.json")).json()
  const judge = Object.fromEntries(samples.map(s => [s.id, 35]))
  for (const s of samples) {
    expect(s.diff).toContain("new result")
    expect(s.diff).toContain("+export const n = 2")
    expect(s.diff).not.toContain("index ")
  }
  for (const r of data.runs) {
    expect(JSON.stringify(samples)).not.toContain(r.id)
    expect(JSON.stringify(samples)).not.toContain(r.head)
    expect(await git(join(study, r.id), ["diff", "--cached"])).toBe("")
  }
  const ratings = join(tmp, "ratings.json")
  const metrics = join(tmp, "metrics.json")
  await save(ratings, judge)
  async function score() {
    await writeFile(metrics, JSON.stringify(obs))
    return run("scorecard", study, bundle, ratings, metrics)
  }
  const card = await score()
  expect(card.manifest).toBe(receipt.manifest)
  expect(card.bundle).toBe(blind.bundle)
  expect(card.tasks[0].results[0].quality.median).toBe(95)
  expect(card.tasks[0].results[0].tokens).toBeNull()
  expect(card.tasks[0].comparisons[0].signal).toBe("within-margin")
  expect(card.tasks[0].comparisons[2].signal).toBe("favors-B")
  await writeFile(ratings, JSON.stringify(Object.fromEntries(samples.map(s => [s.id, 36]))))
  for (const [group, scores] of Object.entries({ A: [92, 95, 96], B: [88, 90, 94] })) {
    data.runs.filter(r => r.group === group).forEach((r, i) => obs[r.id].probe = scores[i] - 36)
  }
  expect((await score()).tasks[0].comparisons[0]).toEqual({
    pair: "A-B", delta: 5, signal: "favors-A", overlap: true, riskGroups: [], invalidGroups: []
  })
  const c = data.runs.find(r => r.group === "C")!.id
  obs[c].risk = true
  expect((await score()).tasks[0].comparisons[1]).toMatchObject({ signal: "risk-veto", riskGroups: ["C"], invalidGroups: [] })
  const id = data.runs.find(r => r.group === "A")!.id
  obs[id].integrity = "leaked"
  expect((await score()).tasks[0].comparisons[0]).toMatchObject({ signal: "inconclusive", invalidGroups: ["A"] })
  obs[id].risk = true
  expect((await score()).tasks[0].comparisons[1]).toMatchObject({ signal: "risk-veto", riskGroups: ["A", "C"], invalidGroups: ["A"] })
  obs[id].probe = 61
  await expect(score()).rejects.toThrow("out-of-range")
  delete obs[id]
  await expect(score()).rejects.toThrow("Missing or extra")
  await writeFile(join(bundle, "blind.json"), "[]")
  await expect(score()).rejects.toThrow("Manifest or blinded samples changed")
  expect(await git(root, ["status", "--porcelain"])).toBe("")
  expect(await readFile(join(root, "main.ts"), "utf8")).toBe("export const n = 1\n")
}, 30000)

test("a local ablation accepts two groups and rejects linked or binary submissions", async () => {
  const root = await project()
  const file = join(tmp, "local.json")
  const study = join(tmp, "local")
  await save(file, { ...plan, C: undefined })
  const receipt = await run("prepare-experiments", root, file, study)
  expect(receipt.runs).toBe(6)
  const data: Study = await Bun.file(join(study, "study.json")).json()
  const item = join(study, data.runs[0].id, "artifact")
  const { head } = data.runs[0]
  const unrelated = head.slice(0, 12) + (head[12] === "f" ? "0" : "f")
  await writeFile(item, ["\uFFFD", head, head.slice(0, 7), head.slice(0, 12).toUpperCase(), data.source.slice(0, 9), unrelated].join(" "))
  await run("blind-artifacts", study, join(tmp, "text"))
  const text = await readFile(join(tmp, "text/blind.json"), "utf8")
  expect(text).toContain("\uFFFD [baseline] [baseline] [baseline] [baseline] " + unrelated)
  await writeFile(item, new Uint8Array([0xc3, 0x28]))
  await expect(run("blind-artifacts", study, join(tmp, "invalid-encoding"))).rejects.toThrow("Non-UTF-8")
  await rm(item)
  await symlink("main.ts", item)
  await expect(run("blind-artifacts", study, join(tmp, "linked"))).rejects.toThrow("separate review")
  await rm(item)
  await writeFile(item, new Uint8Array([0, 1, 2, 3]))
  await expect(run("blind-artifacts", study, join(tmp, "binary"))).rejects.toThrow("separate review")
}, 30000)

for (const judgeMax of [50, 0]) test("scores with the frozen scale, judgeMax " + judgeMax, async () => {
  const root = await project()
  const dir = await mkdtemp(join(tmp, "scale "))
  const file = join(dir, "plan.json")
  const study = join(dir, "study")
  const bundle = join(dir, "bundle")
  const ratings = join(dir, "ratings.json")
  const metrics = join(dir, "metrics.json")
  const probeMax = 100 - judgeMax
  await save(file, { ...plan, judgeMax, probeMax, C: undefined })
  const receipt = await run("prepare-experiments", root, file, study)
  expect(receipt).toMatchObject({ judgeMax, probeMax })
  await run("blind-artifacts", study, bundle)
  const data: Study = await Bun.file(join(study, "study.json")).json()
  const samples: { id: string }[] = await Bun.file(join(bundle, "blind.json")).json()
  const values = Object.fromEntries(samples.map(s => [s.id, judgeMax]))
  await save(ratings, values)
  const row = { probe: probeMax, integrity: "clean", risk: false, covered: true, firstPass: true, tokens: null, calls: 1, seconds: 2, rework: 0 }
  await save(metrics, Object.fromEntries(data.runs.map(r => [r.id, row])))
  await expect(run("scorecard", study, bundle, judgeMax ? "-" : ratings, metrics)).rejects.toThrow("probe-only")
  const card = await run("scorecard", study, bundle, judgeMax ? ratings : "-", metrics)
  expect(card.method).toBe(judgeMax ? "judge-and-probe" : "probe-only")
  expect(card.rows[0]).toMatchObject({ rating: judgeMax || null, probe: probeMax, score: 100 })
  if (judgeMax) {
    values[samples[0].id]++
    await writeFile(ratings, JSON.stringify(values))
    await expect(run("scorecard", study, bundle, ratings, metrics)).rejects.toThrow("out-of-range")
  }
}, 30000)
