import { join } from "node:path"
import { realpath } from "node:fs/promises"
import { args, check, load, record, regular } from "./common"
import { digest, groups, scale, study } from "./study"

function number(value: unknown, limit = Infinity) {
  check(typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= limit, "Missing or out-of-range measurement")
  return value
}

function summary(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const i = Math.floor(sorted.length / 2)
  return { median: (sorted[i] + sorted[sorted.length - i - 1]) / 2, min: sorted[0], max: sorted.at(-1)! }
}

const [dir, bundle, judges, probes] = args("scorecard.ts STUDY_DIR BLIND_DIR JUDGE_JSON_OR_- OBSERVATIONS_JSON", 4)
const data = await study(await realpath(dir))
const { judgeMax, probeMax } = scale(data.plan)
const folder = await realpath(bundle)
for (const path of ["blind.json", "private.json"]) await regular(folder, path)
const samples = await load(join(folder, "blind.json"))
const secret = await load(join(folder, "private.json"))
check(record(secret) && record(secret.key) && Array.isArray(samples) && secret.manifest === digest(data) && secret.samples === digest(samples), "Manifest or blinded samples changed")
check((judges === "-") === (judgeMax === 0), "Use - in place of JUDGE_JSON only for probe-only scoring")
const judge = judgeMax === 0 ? null : await load(judges)
const observations = await load(probes)
const n = data.runs.length
check(record(observations) && Object.keys(observations).length === n, "Missing or extra observations")
check(judgeMax === 0 || (record(judge) && Object.keys(judge).length === n), "Missing or extra judge ratings")
check(samples.length === n && Object.keys(secret.key).length === n, "Missing or extra blind samples")
const ids = new Map<string, string>()
for (const sample of samples) {
  check(record(sample) && typeof sample.id === "string", "Invalid blind ID")
  const run = secret.key[sample.id]
  check(typeof run === "string" && !ids.has(run) && data.runs.some(r => r.id === run && r.task === sample.task), "Blind key mismatch")
  ids.set(run, sample.id)
}

const rows = data.runs.map(run => {
  const id = ids.get(run.id)!
  const rating = record(judge) ? number(judge[id], judgeMax) : null
  const row = observations[run.id]
  check(record(row) && typeof row.risk === "boolean" && typeof row.covered === "boolean" && typeof row.firstPass === "boolean", "Missing risk, coverage or first-pass assessment")
  check(row.integrity === "clean" || row.integrity === "leaked" || row.integrity === "unknown", "Missing isolation audit")
  const measured = (key: string) => row[key] === null ? null : number(row[key])
  const probe = number(row.probe, probeMax)
  return {
    task: run.task, group: run.group, id, rating, probe, score: (rating ?? 0) + probe, risk: row.risk,
    valid: row.integrity === "clean" && row.covered, integrity: row.integrity, covered: row.covered,
    firstPass: row.firstPass, tokens: measured("tokens"), seconds: measured("seconds"),
    calls: measured("calls"), rework: measured("rework")
  }
})

const { plan } = data
const tasks = plan.tasks.map(({ id }) => {
  const results = Object.keys(groups(plan)).map(group => {
    const runs = rows.filter(r => r.task === id && r.group === group)
    const metric = (key: "tokens" | "seconds" | "calls" | "rework") => {
      const values = runs.map(r => r[key])
      return values.every(v => v !== null) ? summary(values) : null
    }
    return {
      group, n: runs.length, invalid: runs.filter(r => !r.valid).length, risks: runs.filter(r => r.risk).length,
      quality: summary(runs.map(r => r.score)), firstPass: runs.filter(r => r.firstPass).length / runs.length,
      tokens: metric("tokens"), seconds: metric("seconds"), calls: metric("calls"), rework: metric("rework")
    }
  })
  const comparisons = results.flatMap((a, i) => results.slice(i + 1).map(b => {
    const delta = a.quality.median - b.quality.median
    const overlap = a.quality.max >= b.quality.min && b.quality.max >= a.quality.min
    const riskGroups = [a, b].filter(r => r.risks).map(r => r.group)
    const invalidGroups = [a, b].filter(r => r.invalid).map(r => r.group)
    const signal = riskGroups.length ? "risk-veto"
      : invalidGroups.length ? "inconclusive"
      : delta >= plan.margin ? "favors-" + a.group : delta <= -plan.margin ? "favors-" + b.group : "within-margin"
    return { pair: a.group + "-" + b.group, delta, signal, overlap, riskGroups, invalidGroups }
  }))
  return { id, results, comparisons }
})
const method = judgeMax ? "judge-and-probe" : "probe-only"
console.log(JSON.stringify({ manifest: digest(data), bundle: digest(secret), method, judgeMax, probeMax, margin: plan.margin, tasks, rows }, null, 2))
