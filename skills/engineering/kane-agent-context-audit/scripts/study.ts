import { join } from "node:path"
import { check, load, record, regular } from "./common"

export type Task = { id: string, prompt: string, rubric: string, probes: string }
export type Edits = Record<string, string | null>
type Scale = { judgeMax: number, probeMax: number }
export type Plan = { tasks: Task[], settings: string, repeats: number, margin: number, B: Edits, C?: Edits } & Partial<Scale>
export type Run = { id: string, task: string, group: string, head: string }
export type Study = { source: string, plan: Plan, runs: Run[] }

export function scale({ judgeMax, probeMax }: { judgeMax?: unknown, probeMax?: unknown }): Scale {
  if (judgeMax === undefined && probeMax === undefined) return { judgeMax: 40, probeMax: 60 }
  check(typeof judgeMax === "number" && Number.isInteger(judgeMax) && judgeMax >= 0 &&
    typeof probeMax === "number" && Number.isInteger(probeMax) && probeMax > 0 && judgeMax + probeMax === 100,
    "Set judgeMax and probeMax together as integers totaling 100, with at least one probe point")
  return { judgeMax, probeMax }
}

export function validate(p: unknown): asserts p is Plan {
  check(record(p) && Array.isArray(p.tasks) && p.tasks.length, "Provide tasks")
  scale(p)
  check(typeof p.settings === "string" && p.settings.trim(), "Freeze model, tools, budget and isolation settings")
  check(typeof p.repeats === "number" && Number.isSafeInteger(p.repeats) && p.repeats >= 3, "Use at least 3 repeats")
  check(typeof p.margin === "number" && p.margin > 0 && p.margin <= 100, "Set a quality margin on the 100 point scale")
  const ids = new Set<string>()
  for (const item of p.tasks) {
    check(record(item) && typeof item.id === "string" && /^[a-z0-9_-]+$/i.test(item.id) && !ids.has(item.id), "Invalid or duplicate task ID")
    ids.add(item.id)
    for (const key of ["prompt", "rubric", "probes"]) check(typeof item[key] === "string" && item[key].trim(), "Missing " + key)
  }
  for (const edits of [p.B, ...(p.C !== undefined ? [p.C] : [])]) {
    check(record(edits) && Object.keys(edits).length, "Each variant needs explicit text changes")
    for (const text of Object.values(edits)) check(text === null || (typeof text === "string" && !text.includes("\0")), "Expected text or null")
  }
}

export function groups(p: Plan): Record<string, Edits> {
  return { A: {}, B: p.B, ...(p.C && { C: p.C }) }
}

export function digest(value: unknown) {
  return Bun.SHA256.hash(JSON.stringify(value), "hex")
}

export async function study(dir: string): Promise<Study> {
  await regular(dir, "study.json")
  const data = await load(join(dir, "study.json"))
  check(record(data) && typeof data.source === "string" && Array.isArray(data.runs), "Invalid manifest")
  validate(data.plan)
  const counts = new Map<string, number>()
  const ids = new Set<string>()
  for (const row of data.runs) {
    check(record(row) && typeof row.id === "string" && /^[a-f0-9-]{36}$/.test(row.id) && !ids.has(row.id), "Invalid run ID")
    check(typeof row.head === "string" && /^[a-f0-9]{40,64}$/.test(row.head), "Invalid baseline")
    ids.add(row.id)
    const key = JSON.stringify([row.task, row.group])
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  for (const task of data.plan.tasks) {
    for (const group of Object.keys(groups(data.plan))) {
      const key = JSON.stringify([task.id, group])
      check(counts.get(key) === data.plan.repeats, "Unbalanced run manifest")
      counts.delete(key)
    }
  }
  check(!counts.size, "Unexpected runs")
  return { source: data.source, plan: data.plan, runs: data.runs }
}
