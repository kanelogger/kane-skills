import { afterEach, beforeEach, expect, test } from "bun:test"
import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { digest } from "../templates"
import { operate } from "../engine"
import { Project } from "../io"

let root: string
let project: string
let main: string
const key = "independent-review/independent-review"
const initial = "docs/independent-review.md"
const guide = "team/审阅 GUIDE.md"
const moved = "team/现行审阅规则.md"
const official = "# 审阅\r\n\r\n## 复核\r\n\r\n发布变更由独立成员复核。"
const id = ["--id", "independent-review"]
const read = (file: string) => readFile(join(project, file), "utf8")
const write = (file: string, body: string) => writeFile(join(project, file), body)

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "harness-reroute-"))
  project = join(root, "project")
  main = join(root, "skill/scripts/main.ts")
  await cp(join(import.meta.dir, "../.."), join(root, "skill"), { recursive: true })
  await mkdir(project)
})
afterEach(async () => { await rm(root, { recursive: true, force: true }) })

async function cli(args: string[], exit = 0) {
  const proc = Bun.spawn([process.execPath, main, ...args], { stdout: "pipe", stderr: "pipe" })
  const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited])
  expect(code, out + err).toBe(exit)
  return JSON.parse(out || err)
}

async function decide(from: string, path: string) {
  const [part] = (await cli(["status", project, ...id, "--detail"])).parts
  return {
    key, mode: "reference" as const, reason: "已核对新版审阅规则和复核要求",
    from, fromExpected: (await cli(["fingerprint", project, from])).sha256,
    fromBaseline: part.fromBaseline,
    path, expected: (await cli(["fingerprint", project, path])).sha256, base: part.base, incoming: part.incoming,
  }
}

async function prepare() {
  await cli(["apply", "init", project, ...id, "--id", "workflow"])
  await mkdir(join(project, "team"))
  await write(guide, official)
}

async function command(op: "apply" | "plan", action: "upgrade" | "adopt", decision: object, exit = 0) {
  const path = join(root, "decision.json")
  await writeFile(path, JSON.stringify(Array.isArray(decision) ? decision : [decision]))
  return cli([op, action, project, ...id, "--decisions", path, "--diff"], exit)
}

function links(text: string) {
  const result: string[] = []
  Bun.markdown.render(text, { link(label, { href }) { result.push(decodeURIComponent(href)); return label } })
  return result
}

async function customizeWorkflow(addition: string) {
  const [part] = (await cli(["status", project, "--id", "workflow", "--detail"])).parts
  const path = join(root, "workflow.json")
  await writeFile(path, JSON.stringify([{ key: part.key, mode: "merge", path: part.path,
    body: part.current + addition, reason: "发布组的专项复核", expected: part.expected, base: part.base, incoming: part.incoming }]))
  await cli(["apply", "upgrade", project, "--id", "workflow", "--decisions", path])
  return part
}

test("one decision rebinds a filled template, preserving team text, workflow links, navigation and replay", async () => {
  await prepare()
  const old = await read(initial)
  const inside = "## 旧复核\n\n维护者复核发布记录。\n"
  const outside = "\n## 历史条款\r\n\r\n发布组保存七年。"
  const filled = old.replace("<!-- kane-agent-harness:end", inside + "\n<!-- kane-agent-harness:end") + outside
  await write(initial, filled)
  await write("meeting.md", "[历史条款](docs/independent-review.md#历史条款)\r\n")
  const planFiles = [initial, guide, "AGENTS.md", "docs/workflow.md", ".agents/harness.json", "meeting.md"]
  const before = await Promise.all(planFiles.map(read))
  const decision = await decide(initial, guide)
  const plan = await command("plan", "upgrade", decision)
  expect(plan.changes.map((row: {path: string}) => row.path).sort()).toEqual([initial, "AGENTS.md", "docs/workflow.md", ".agents/harness.json"].sort())
  expect(await Promise.all(planFiles.map(read))).toEqual(before)
  expect((await command("apply", "upgrade", decision)).changes).toEqual(plan.changes)
  expect((await read(initial)).replaceAll("\r\n", "\n")).toContain(inside)
  expect(await read(initial)).toEndWith(outside)
  expect(await read(initial)).not.toContain("kane-agent-harness:")
  expect(await read(guide)).toBe(official)
  expect(await read("meeting.md")).toBe(before[5]!)
  expect(links(await read("AGENTS.md"))).toContain(guide)
  expect(links(await read("AGENTS.md"))).not.toContain(initial)
  expect(links(await read("docs/workflow.md"))).toContain("../" + guide)
  const report = await cli(["verify", project, ...id])
  expect(report.parts[0]).toMatchObject({ path: guide, mode: "reference", fromBaseline: digest(official.trimEnd()) })
  expect((await command("apply", "upgrade", decision)).changes).toEqual([])
}, 20000)

test("a moved guide can be adopted once team backlinks are repaired; stale evidence never writes", async () => {
  await prepare()
  await command("apply", "adopt", await decide(initial, guide))
  expect(await Bun.file(join(project, initial)).exists()).toBe(false)
  await write("meeting.md", "[复核](team/审阅%20GUIDE.md#复核)\n")
  await rename(join(project, guide), join(project, moved))
  const decision = await decide(guide, moved)
  const governed = ["AGENTS.md", "docs/workflow.md", ".agents/harness.json", moved]
  const initialState = await Promise.all(governed.map(read))
  for (const stale of [{ from: initial }, { fromExpected: digest("stale") }, { fromBaseline: digest("stale") }, { expected: digest("stale") }, { base: digest("stale") }, { incoming: digest("stale") }]) {
    expect((await command("apply", "adopt", { ...decision, ...stale }, 1)).changes).toEqual([])
  }
  const blocked = await command("apply", "adopt", decision, 1)
  expect(blocked.errors.join("\n")).toContain("meeting.md")
  expect(await Promise.all(governed.map(read))).toEqual(initialState)
  await write("meeting.md", "[复核](team/现行审阅规则.md#复核)\n\n[旧死链](other.md)\n")
  const plan = await command("plan", "adopt", decision)
  expect(await Promise.all(governed.map(read))).toEqual(initialState)
  expect((await command("apply", "adopt", decision)).changes).toEqual(plan.changes)
  expect(links(await read("docs/workflow.md"))).toContain("../" + moved)
  expect(links(await read("AGENTS.md"))).toContain(moved)
  expect(await read(moved)).toBe(official)
  expect((await cli(["verify", project])).status).toBe("ok")
  expect((await command("apply", "adopt", decision)).changes).toEqual([])
}, 20000)

test("a retained team document prevents deletion of a still-referenced generated guide or anchor", async () => {
  await prepare()
  const decision = await decide(initial, guide)
  const before = await read(".agents/harness.json")
  await write("meeting.md", "[原规则](docs/independent-review.md)\n")
  expect((await command("apply", "upgrade", decision, 1)).errors.join("\n")).toContain("meeting.md")
  const body = (await read(initial)) + "\n历史条款仍在。\n"
  await write(initial, body)
  await write("meeting.md", "[原说明](docs/independent-review.md#独立审阅)\n")
  expect((await command("apply", "upgrade", await decide(initial, guide), 1)).errors.join("\n")).toContain("meeting.md")
  expect(await read(initial)).toBe(body)
  expect(await read(".agents/harness.json")).toBe(before)
}, 20000)

test("a mixed managed workflow can rebind only its current link and keep the historical clause at the old guide", async () => {
  await prepare()
  await command("apply", "upgrade", await decide(initial, guide))
  const workflow = "docs/workflow.md"
  const history = "\n发布组附录见[上版发布组复核](../team/审阅%20GUIDE.md#复核)。\n"
  const part = await customizeWorkflow(history)
  await write("notes.md", "[旧版复核](team/审阅%20GUIDE.md#复核)\n")
  const outside = "\r\n工单引用[原复核](../team/审阅%20GUIDE.md#复核)。"
  await write(workflow, (await read(workflow)) + outside)
  const updated = "# 生效版本\n\n## 复核\n\n由另一位维护者复核。\n"
  await write(moved, updated)
  const tracked = ["AGENTS.md", ".agents/harness.json", workflow, guide, moved, "notes.md"]
  const before = await Promise.all(tracked.map(read))
  const rebind = await decide(guide, moved)
  for (const op of ["plan", "apply"] as const) {
    const blocked = await command(op, "upgrade", rebind, 1)
    expect(blocked.issues.map((i: { key: string }) => i.key)).toEqual([part.key])
    expect(blocked.issues[0].reason).toContain("keep")
    expect(blocked.issues[0].reason).toContain("merge")
    expect(blocked.changes).toEqual([])
    expect(await Promise.all(tracked.map(read))).toEqual(before)
  }
  const [issue] = (await command("plan", "upgrade", rebind, 1)).issues
  const next = part.current.replace("../team/%E5%AE%A1%E9%98%85%20GUIDE.md", "../team/现行审阅规则.md")
  expect(next).not.toBe(part.current)
  const merge = { ...issue, mode: "merge", reason: "工作流读现行审阅规则，发布组附录仍以旧版为据", body: next + history }
  const stale = await command("apply", "upgrade", [rebind, { ...merge, expected: digest("旧正文") }], 1)
  expect(stale.issues[0].key).toBe(part.key)
  expect(await Promise.all(tracked.map(read))).toEqual(before)
  const missing = { ...merge, body: next + "\n[发布组复核](../team/现行审阅规则.md#缺失条款)\n" }
  expect((await command("apply", "upgrade", [rebind, missing], 1)).errors.join("\n")).toContain(workflow)
  expect(await Promise.all(tracked.map(read))).toEqual(before)
  const plan = await command("plan", "upgrade", [rebind, merge])
  expect(plan.changes.map((c: { path: string }) => c.path).sort()).toEqual([workflow, "AGENTS.md", ".agents/harness.json"].sort())
  expect(await Promise.all(tracked.map(read))).toEqual(before)
  expect((await command("apply", "upgrade", [rebind, merge])).changes).toEqual(plan.changes)
  const result = await read(workflow)
  expect(result).toContain(history)
  expect(result).toEndWith(outside)
  expect(links(result)).toContain("../" + moved)
  expect(links(result)).toContain("../" + guide + "#复核")
  expect(links(result)).not.toContain("../" + guide)
  expect(await read(moved)).toBe(updated)
  expect(await read(guide)).toBe(official)
  expect(await read("notes.md")).toBe(before[5]!)
  expect((await cli(["verify", project, "--id", "workflow"])).parts[0].status).toContain("exception")
  expect((await command("apply", "upgrade", [rebind, merge])).changes).toEqual([])
}, 20000)

test("a historical link in an unselected locally edited part accepts keep in the rebind plan", async () => {
  await prepare()
  const old = "team/v1.md"
  const next = "team/v2.md"
  await write(old, official)
  await write(next, "## 复核\n\n新版条款。\n")
  await command("apply", "adopt", await decide(initial, old))
  await cli(["apply", "add", project, "--id", "testing"])
  const path = "docs/testing.md"
  const history = "审计证据固定引用[复核](../team/v1.md#复核)。"
  const draft = (await read(path)).replace("<!-- kane-agent-harness:end", history + "\n<!-- kane-agent-harness:end")
  await write(path, draft)
  const paths = [path, next, old, "docs/workflow.md", "AGENTS.md", ".agents/harness.json"]
  const before = await Promise.all(paths.map(read))
  const rebind = await decide(old, next)
  const blocked = await command("plan", "adopt", rebind, 1)
  const [issue] = blocked.issues
  expect(issue.path).toBe(path)
  const keep = { ...issue, mode: "keep", reason: "历史复核保留旧原文" }
  const plan = await command("plan", "adopt", [rebind, keep])
  expect(plan.changes.map((c: { path: string }) => c.path).sort()).toEqual(paths.slice(3).sort())
  expect(await Promise.all(paths.map(read))).toEqual(before)
  expect((await command("apply", "adopt", [rebind, keep])).changes).toEqual(plan.changes)
  expect(await Promise.all(paths.slice(0, 3).map(read))).toEqual(before.slice(0, 3))
  expect(links(await read("docs/workflow.md"))).toContain("../" + next)
  expect((await cli(["verify", project])).status).toBe("ok")
  expect((await command("apply", "adopt", [rebind, keep])).changes).toEqual([])
}, 20000)

test("a generated template that survives rebind still validates a kept clause, while an emptied template transfers its links", async () => {
  await prepare()
  await write(guide, "# 独立审阅\n\n团队审阅条款。\n")
  const workflow = "docs/workflow.md"
  await customizeWorkflow("\n[原依据](independent-review.md#独立审阅)\n")
  const template = await read(initial)
  await write(initial, template + "\n团队的历史记录。\n")
  const paths = [workflow, initial, guide, "AGENTS.md", ".agents/harness.json"]
  const before = await Promise.all(paths.map(read))
  const retained = await decide(initial, guide)
  const [issue] = (await command("plan", "upgrade", retained, 1)).issues
  expect(issue.path).toBe(workflow)
  const keep = { ...issue, mode: "keep", reason: "沿用原链接" }
  const blocked = await command("apply", "upgrade", [retained, keep], 1)
  expect(blocked.errors.join("\n")).toContain(workflow + " → independent-review.md#独立审阅")
  expect(await Promise.all(paths.map(read))).toEqual(before)
  await write(initial, template)
  const emptied = await decide(initial, guide)
  const plan = await command("plan", "upgrade", emptied)
  expect(plan.changes).toContainEqual(expect.objectContaining({ path: initial, operation: "remove" }))
  expect(await read(initial)).toBe(template)
  expect((await command("apply", "upgrade", emptied)).changes).toEqual(plan.changes)
  expect(links(await read(workflow))).toContain("../" + guide + "#独立审阅")
  expect((await cli(["verify", project])).status).toBe("ok")
  expect((await command("apply", "upgrade", emptied)).changes).toEqual([])
}, 20000)

test("custom managed clause links follow a physical move only after the new anchor exists", async () => {
  await prepare()
  await command("apply", "upgrade", await decide(initial, guide))
  const workflow = "docs/workflow.md"
  await customizeWorkflow("\n发布组附录见[发布组复核](../team/审阅%20GUIDE.md#复核)。\n")
  await rename(join(project, guide), join(project, moved))
  await write(moved, "# 审阅\n\n新版条款。\n")
  const tracked = ["AGENTS.md", ".agents/harness.json", workflow, moved]
  const before = await Promise.all(tracked.map(read))
  const blocked = await command("apply", "upgrade", await decide(guide, moved), 1)
  expect(blocked.errors.join("\n")).toContain(workflow)
  expect(await Promise.all(tracked.map(read))).toEqual(before)
  await write(moved, official)
  const rebind = await decide(guide, moved)
  await command("apply", "upgrade", rebind)
  expect(links(await read(workflow))).toContain("../" + moved + "#复核")
  expect((await cli(["verify", project])).status).toBe("ok")
  expect((await command("apply", "upgrade", rebind)).changes).toEqual([])
}, 20000)

test("a case-only guide rename binds the exact new name once and still rejects team links to its old spelling", async () => {
  await prepare()
  const old = "team/GUIDE.md"
  const next = "team/guide.md"
  await write(old, official)
  await command("apply", "upgrade", await decide(initial, old))
  await rename(join(project, old), join(project, next))
  const [missing] = (await cli(["status", project, ...id, "--detail"])).parts
  expect(missing.status).toContain("missing")
  expect(missing.expected).toBeNull()
  expect((await cli(["fingerprint", project, old])).sha256).toBeNull()
  await cli(["fingerprint", project, "team/Guide.md"], 2)
  await write("notes.md", "[旧版](team/GUIDE.md#复核)\n")
  const decision = await decide(old, next)
  const tracked = ["AGENTS.md", ".agents/harness.json", "docs/workflow.md", next]
  const before = await Promise.all(tracked.map(read))
  const blocked = await command("apply", "upgrade", decision, 1)
  expect(blocked.errors.join("\n")).toContain("notes.md")
  expect(await Promise.all(tracked.map(read))).toEqual(before)
  await write("notes.md", "[现行](team/guide.md#复核)\n")
  await command("plan", "upgrade", decision)
  expect(await Promise.all(tracked.map(read))).toEqual(before)
  const repo = await Project.open(project)
  const candidate = await operate(repo, join(root, "skill/assets"), "upgrade", { ids: ["independent-review"], decisions: [decision] })
  expect(candidate.issues).toEqual([])
  expect(candidate.guards.filter(g => g.path.toLowerCase() === next)).toEqual([{ path: next, before: official, after: official }])
  await write(next, official + "\n复核期间的新改动")
  await expect(repo.commit([...candidate.changes, ...candidate.guards])).rejects.toThrow("内容已变化")
  expect(await read(".agents/harness.json")).toBe(before[1]!)
  expect(await read("AGENTS.md")).toBe(before[0]!)
  await write(next, official)
  await command("apply", "upgrade", decision)
  expect(links(await read("AGENTS.md"))).toContain(next)
  expect(links(await read("docs/workflow.md"))).toContain("../" + next)
  expect(await read(next)).toBe(official)
  expect((await cli(["verify", project])).status).toBe("ok")
  expect((await command("apply", "upgrade", decision)).changes).toEqual([])
}, 20000)
