# kane-architecture-diagram · 架构图

把系统描述、代码仓库或部署配置画成一张可直接在浏览器里打开的架构图。适合解释服务如何调用、事件流向哪里，以及哪些组件部署在同一区域；也可以用来更新已有架构图。

## 用法

将包含 [SKILL.md](SKILL.md) 的整个技能目录安装或复制到支持 Agent Skills 的运行时。在 Codex 中可这样调用：

```text
使用 $kane-architecture-diagram 画出订单系统。网页调用订单 API，API 写入订单库，
再把订单创建事件发到消息队列，由通知服务消费。保存到 docs/orders.html。
```

```text
使用 $kane-architecture-diagram，结合这个仓库的 Compose 配置和路由代码，
画出请求从入口到数据库的路径，标出哪些服务能被外部访问。
```

给出现有系统时，提供组件与连接关系，或指出能查到它们的项目目录。想讨论尚未实施的方案时，可以直接要求画「参考架构」。更新旧图时，提供原 HTML 路径和需要调整的部分。

## 输出与导出

默认交付一份 HTML，包含深色 SVG 主图、图例、三张摘要卡和页脚。可指定输出路径；省略时写入当前工作目录。打开后点击标题旁的 **⋯**，可以复制高清图片、下载 PNG，或下载保留深色背景的单页 PDF。需要单独的图片或 PDF 文件时，可以在请求中指定。

图面可以离线阅读，无需构建或本地服务。导出需要浏览器能加载 jsDelivr 上的 html2canvas 和 jsPDF；复制图片还需要浏览器支持图片剪贴板并允许写入，受限时可用 PNG 下载。

本技能改编自 Cocoon AI 的 [Architecture Diagram Generator](https://github.com/Cocoon-AI/architecture-diagram-generator)，按 [MIT 许可](LICENSE) 分发。
