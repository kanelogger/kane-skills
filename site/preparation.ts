export const preparation: Record<string, [zh: string, en: string]> = {
  "article-analyzer": [
    "给出可读取的原文或全文链接，并说明你更关心论证、事实核验还是行动启示。",
    "Provide the full text or a readable link. Say whether you need an argument map, a fact audit, or implications for action.",
  ],
  "kane-explainer": [
    "可直接选 1 了解概念（eli5）、2 厘清关系（show-me）、3 学习指定文章、4 重新解释上一段回答（rephrase）或 5 视频讲解（video）。视频优先讲指定主题，其次是当前话题，都没有时讲当前代码库的架构。",
    "Choose 1 for a concept (eli5), 2 for relationships (show-me), 3 to study an article you provide, 4 to rephrase the last answer (rephrase), or 5 for a narrated video (video). The video covers your chosen topic, then falls back to the current discussion or, if neither is available, the current repository’s architecture.",
  ],
  "concept-fable": [
    "指定想解释的概念及其领域。有理论出处或争议时，一并给出可核对的资料。",
    "Name the concept and its field. Share any sources that clarify the theory or disputed interpretations.",
  ],
  "douban-dice-review": [
    "给出片名或电影素材。随机掷骰脚本可用 Node.js 或 Bun 运行。",
    "Provide the film title or source material. The dice script runs on Node.js or Bun.",
  ],
  "subtext-article": [
    "给出已有字幕或转写文本，如 SRT、VTT 或纯文本。需要先转写音视频时，请先准备转写稿。",
    "Provide existing captions or a transcript such as SRT, VTT, or plain text. Have any audio or video transcribed first.",
  ],
  "document-clarifier": [
    "提供完整成稿及目标读者。有术语表或引用规范时，请一并给出。",
    "Share the complete draft and its intended readers. Include any glossary or citation conventions.",
  ],
  "kane-translate": [
    "提供正文、可读文件或 HTTPS 链接，注明目标语言。可附术语表和风格要求。",
    "Provide text, a readable file, or an HTTPS link and name the target language. Add a glossary or style requirements if available.",
  ],
  "merge-drafts": [
    "准备至少两份稿件，并指出需要保留的结构或材料。源稿会保留。",
    "Supply at least two drafts and identify any structure or material you want to retain. The originals are preserved.",
  ],
  "blog-checker": [
    "提供完整的中文技术文章。只给片段时，审查限于可见内容。",
    "Share the complete Chinese technical article. With an excerpt, the review covers only the material provided.",
  ],
  "kane-article-illustrator": [
    "提供正文或可读文件，可附参考图。会集中询问影响结果的缺项，并把答案用于计划和提示词；已有要求不重复问，也可明确委托推荐。实际出图需可用生图与看图工具。",
    "Provide the text or a readable file, with optional references. Missing requirements are asked together and applied to the plan and prompts; known answers are reused, and you may delegate choices. Images need generation and viewing tools.",
  ],
  "kane-cover-image": [
    "提供文章、摘要、标题或主题，可附参考图，不要求完整文章。会集中补齐交付形式、受众与用途、风格、尺寸、可见文字、数量和元素约束，已有答案不重复问。仅提示词无需生图工具；实际图片需可用且已授权的生图工具与看图验收能力，无自带脚本。",
    "Provide an article, summary, title, or topic, with optional reference images; a complete article is not required. Missing deliverable, audience and use, style, dimensions, visible text, count, and element constraints are clarified together, with known answers reused. Prompts need no image tool; images need an available, authorized generation tool and visual review. No bundled scripts are required.",
  ],
  "kane-infographic": [
    "提供文章、笔记、结构化数据或主题材料。会集中补齐交付形式、受众与用途、风格、尺寸、语言、数量和关键内容，并用于文案、布局与完整独立提示词。仅提示词无需生图工具；图片需已有授权的生图工具及看图验收能力，无自带脚本。",
    "Provide an article, notes, structured data, or topic materials. Missing deliverable, audience and use, style, dimensions, language, count, and key content are clarified together and applied to copy, layout, and complete standalone prompts. Prompts need no image tool; images need an already authorized generation tool and visual review. No bundled scripts are required.",
  ],
  "kane-xhs-images": [
    "提供文章、笔记或主题材料，可附参考图。会集中补齐交付形式、受众与读者所得、风格、比例尺寸、数量、语言、必留禁用内容及参考素材用途，并用于逐页文案、图形关系、构图和提示词；推荐的 3:4 比例经确认后生效。仅提示词无需生图服务；图片需可用且已授权的生图与看图工具，无自带脚本，不附带发布或流量承诺。",
    "Provide an article, notes, or topic materials, with optional references. Missing deliverable, audience and takeaway, style, ratio and dimensions, count, language, required and excluded content, and reference use are clarified together and applied to page copy, visual relationships, composition, and prompts. The recommended 3:4 ratio applies after confirmation. Prompts need no generation service; images need available, authorized generation and viewing tools. No bundled scripts, publishing, or traffic guarantees are included.",
  ],
  "kane-bilibili-transcript": [
    "提供视频链接或 BV 号。视频须已有字幕轨，受限字幕可能需要已登录的 B 站浏览器会话。",
    "Provide a video URL or BV ID. The video needs an existing caption track. Restricted tracks may require a signed-in Bilibili session.",
  ],
  "kane-youtube-transcript": [
    "提供视频链接或 ID，选择字幕语言和格式。视频须有可访问的 YouTube 字幕轨。",
    "Provide a video URL or ID, along with the subtitle language and format. The video needs an accessible YouTube caption track.",
  ],
  "kane-compress-image": [
    "提供本地静态图片或目录，以及期望的格式和质量。脚本使用 Bun 和 Sharp。",
    "Provide local still images or a directory, plus your preferred format and quality. The script uses Bun and Sharp.",
  ],
  "kane-url-to-markdown": [
    "提供 HTTPS 链接及可读正文。动态或登录页需要浏览器会话，直接运行保存脚本时要指定输入方式。",
    "Provide an HTTPS URL and accessible article text. Dynamic or gated pages need a browser session. Choose an input mode when running the save script directly.",
  ],
  "kane-post-to-wx": [
    "提供成稿和素材。文章预览使用 Bun 1.3.8 或更新版本，写入草稿或发表需要已登录的公众号后台。",
    "Provide a finished draft and assets. Article previews use Bun 1.3.8 or later. Saving drafts or publishing requires a signed-in Official Account.",
  ],
  "kane-post-to-x": [
    "提供成稿和素材。线上操作需要已登录的 X 账号，长文发表还取决于该账号的 Articles 权限。",
    "Provide a finished draft and assets. Online steps need a signed-in X account. Publishing an Article also depends on the account’s Articles access.",
  ],
  "kane-post-to-weibo": [
    "准备正文和本地媒体文件。网页交接需要已登录的微博账号，头条文章本地转换使用 Bun 1.3.8 或更新版本。",
    "Prepare the text and local media files. Browser handoff needs a signed-in Weibo account. Local Article conversion uses Bun 1.3.8 or later.",
  ],
  "kane-clarify-questions": [
    "点名 $kane-clarify-questions，提供任务目标与现有材料即可；无需先填固定问卷，信息充足时不提问。",
    "Invoke $kane-clarify-questions and share your task goal and existing materials. No fixed questionnaire is required; sufficient context means no questions are needed.",
  ],
  "requirement-explorer": [
    "先提供原始业务需求、涉及的角色和已知约束，随后确认项目特有的规则与边界。",
    "Start with the business need, the people involved, and known constraints. Then confirm project-specific rules and boundaries.",
  ],
  "github-reuse-scout": [
    "说明目标需求、项目目录和技术约束。搜索和检出脚本使用 Python 3.9 或更新版本、curl 和 Git。",
    "Describe the need, project directory, and technical constraints. Search and checkout scripts use Python 3.9 or later, curl, and Git.",
  ],
  "kane-task-planner": [
    "点名 $kane-task-planner，提供任务目标、期望产出及已知约束；可附任务材料和可用技能清单。无需额外依赖，仅交付执行前计划。",
    "Invoke $kane-task-planner with your task goal, expected outputs, and known constraints. Optionally include task materials and available skills. No extra dependencies are required; it delivers a plan before execution only.",
  ],
  "kane-migrate-to-rust": [
    "点名 $kane-migrate-to-rust，提供 GitHub HTTPS 地址或本地目录及代表性工作负载。需要 Python 3.10+、Git、Rust/Cargo、Clippy 和原项目构建工具；LLVM PGO 还需匹配工具链的 llvm-profdata。",
    "Invoke $kane-migrate-to-rust with a GitHub HTTPS URL or local directory and a representative workload. Requires Python 3.10+, Git, Rust/Cargo, Clippy, and the legacy build tools; LLVM PGO also needs a toolchain-compatible llvm-profdata.",
  ],
  "kane-agent-harness": [
    "提供目标目录和要采用或调整的规则。维护共享模板时指定可写的技能源码目录。项目脚本通过 Bun 在 macOS 或 Linux 上运行。",
    "Provide the project directory and the controls to adopt or adjust. For shared template changes, identify the writable skill source. Project operations use Bun on macOS or Linux.",
  ],
  "kane-agent-context-audit": [
    "提供可读的项目目录。清单脚本需要 Bun，Git 仓库还需要 Git。盲测另需真实任务、隔离环境、运行日志和独立裁判。",
    "Provide a readable project directory and Bun, plus Git for Git repositories. Blinded evaluations also need representative tasks, isolated runs, logs and an independent judge.",
  ],
  "kane-architecture-diagram": [
    "提供系统描述、可读的仓库或部署资料。若只想看某个子系统或某条调用链，注明它的范围。",
    "Provide a system description, a readable repository, or deployment files. If you want to focus on one subsystem or trace a particular request, specify its scope.",
  ],
  "kane-project-wiki": [
    "在可读源码、可写 Wiki 的项目中调用。可指定设计资料、变更文件或 Git 比较范围。批量检查链接和行号使用支持 Bun.markdown.render 的 Bun。",
    "Run where the agent can read source files and write wiki pages. You can specify design documents, changed paths or a Git range. The link and line checker uses Bun with Bun.markdown.render.",
  ],
  "it-system-skill-distiller": [
    "提供系统目录、现有资料和输出位置。动态验证还需要明确测试环境和操作权限。",
    "Provide the system directory, existing material, and an output location. Dynamic verification also needs a test environment and defined permissions.",
  ],
  "simplify-codebase": [
    "指定仓库或子系统、关注的复杂度，以及可运行的验证命令。可以先审计，再决定是否改动。",
    "Name the repository or subsystem, the complexity to investigate, and available verification commands. Start with an audit if you want to review the evidence first.",
  ],
  "git-commit-push": [
    "指定本次任务的改动范围，选择快捷、全面或深度，再选择仅提交或提交并推送；需要推送时确保 Git 上游可用。",
    "Identify this task’s changes, choose Quick, Comprehensive, or Deep mode, then commit only or commit and push; pushing needs a working Git upstream.",
  ],
  "kane-task-retro": [
    "提供可见会话或相关片段，尽量附上原始目标、交付物和验收记录。",
    "Provide a visible conversation or relevant excerpts. Include the original goal, deliverables, and acceptance evidence where available.",
  ],
  "kane-task-cleanup": [
    "明确允许清理的任务和目录。停止后台进程需要另外授权。",
    "Identify the task and directories you want reviewed. Stopping background processes requires separate authorization.",
  ],
}
