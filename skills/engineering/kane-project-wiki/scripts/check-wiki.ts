import { readFile, realpath, stat } from "node:fs/promises"
import { dirname, isAbsolute, relative, resolve, sep } from "node:path"

type Link = { text: string, href: string }

function links(body: string) {
  const found: Link[] = []
  Bun.markdown.render(body, {
    link(text, { href }) { found.push({ text, href }); return text },
    image(text, { src }) { found.push({ text: "", href: src }); return text },
  })
  return found
}

function within(dir: string, path: string) {
  const rel = relative(dir, path)
  return !isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep)
}

async function main(project: string, output = "docs/wiki") {
  if (!project) throw new Error("用法 bun check-wiki.ts PROJECT [WIKI]")
  if (!Bun.markdown?.render) throw new Error("需要支持 Bun.markdown.render 的 Bun")
  const root = await realpath(project)
  const dir = resolve(root, output)
  const wiki = await realpath(dir)
  if (within(root, dir) && !within(root, wiki)) throw new Error("Wiki 目录链接指向项目之外")
  const pages = new Bun.Glob("**/*.{md,markdown,MD,MARKDOWN}")
  const files = await Array.fromAsync(pages.scan({ cwd: wiki, dot: true, onlyFiles: true, followSymlinks: false }))
  if (!files.includes("index.md")) throw new Error("Wiki 缺少 index.md")
  const lines = new Map<string, number>()
  let total = 0
  let ranges = 0
  let errors = 0

  function checkPath(path: string) {
    if (!within(root, path) && !within(wiki, path)) throw new Error("目标超出项目和 Wiki 目录")
  }

  async function check(page: string, { text, href }: Link) {
    const [url, hash = ""] = href.split(/#(.*)/s)
    const file = decodeURIComponent(url!.split("?")[0]!)
    const anchor = decodeURIComponent(hash)
    if (file.includes("\\") || file.startsWith("/") || isAbsolute(file)) throw new Error("请使用相对路径")
    const target = file ? resolve(dirname(page), file) : page
    checkPath(target)
    const actual = await realpath(target)
    checkPath(actual)

    const path = relative(root, target).split(sep).join("/")
    const position = text.trim().match(/^(.+):(\d+)(?:-(\d+))?$/)
    const name = position?.[1] ?? ""
    const matches = name === path || name.endsWith(" " + path)
    const label = matches || /\/|\.[^.\s]+$/.test(name) ? position : null
    const fragment = anchor.match(/^L(\d+)(?:-L(\d+))?$/)
    if (anchor && !fragment && (label || /^L\d/.test(anchor))) throw new Error("行号锚点格式不正确")
    if (!label && !fragment) return
    if (label && !matches) throw new Error("显示路径与链接目标不符，实际指向 " + path)
    const span = label ? label.slice(2) : fragment!.slice(1)
    const start = Number(span[0])
    const end = Number(span[1] ?? start)
    if (fragment && (start !== Number(fragment[1]) || end !== Number(fragment[2] ?? fragment[1]))) {
      throw new Error("显示行号与锚点不符")
    }
    if (!lines.has(actual)) {
      if (!(await stat(actual)).isFile()) throw new Error("行号目标必须是文件")
      const body = await readFile(actual, "utf8")
      const count = (body.match(/\r\n?|\n/g)?.length ?? 0) + (body && !/[\r\n]$/.test(body) ? 1 : 0)
      lines.set(actual, count)
    }
    const count = lines.get(actual)!
    if (start < 1 || end < start || end > count) throw new Error("行号越界或倒序，文件共 " + count + " 行")
    ranges++
  }

  for (const file of files.sort()) {
    const page = resolve(wiki, file)
    for (const link of links(await readFile(page, "utf8"))) {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(link.href)) continue
      total++
      try {
        await check(page, link)
      } catch (err) {
        errors++
        console.error(file + " → " + link.href + " · " + (err instanceof Error ? err.message : String(err)))
      }
    }
  }
  console.log(files.length + " 页，" + total + " 个本地链接，" + ranges + " 处有效行号，" + errors + " 个问题")
  if (errors) process.exitCode = 1
}

await main(process.argv[2]!, process.argv[3]).catch(err => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exitCode = 1
})
