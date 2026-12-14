# 未名工具箱 · PKU OpenBox

面向北京大学非 CS 本科生（文、社、经、管及大一新生）的**零门槛开源校园工具聚合平台**（《创业思维》课程 v1 MVP）。

> 把 GitHub 上好用的校园与学习开源工具，变成打开网页就能用的中文工具箱：零后端、零校园账密提交、纯浏览器本地运行。

## 核心功能结构

- **第一区：5 款 A 类内置工具（网页即点即用，按需懒加载）**
  - **北大绩点模拟器** (`#/tool/gpa`)：严格采用北大官方公式 `4 - 3 × (100 - x)² / 1600`，支持 `P/NP/W/I/EX/F`、文本表格粘贴导入与目标 GPA 反推。
  - **北大校历课表转 ICS** (`#/tool/ics`)：内置实测校本部 12 节作息（`08:00–21:30`）及 2026–2027 校历停课规则，纯浏览器导出标准 `.ics` 日历。
  - **本地 PDF 轻处理（4 合 1）** (`#/tool/pdf`)：基于 `pdf-lib` 与 `pdfjs-dist` 在浏览器本地完成合并、拆分、旋转与逐页转 PNG 打包 ZIP，文件绝不上传。
  - **论文交稿急救台** (`#/tool/paper`)：DOI / BibTeX 一键输出 GB/T 7714-2015 / APA 7 / MLA 9 引文 + 中英混排自动纠错 + 中英文字数统计。
  - **AI 复习大纲秒变导图** (`#/tool/mindmap`)：基于 `markmap` 将 Markdown 大纲实时渲染为可折叠交互导图，免费无水印导出 SVG / PNG。
- **第二区：6 张 C 类 / 免后端外链小白避坑引导卡**
  - 覆盖 `PKU-Art`、`PKU-Get`、`DeskCal`、`拼好课 Pinhaoke`、`PKUElectiveHelper`（内嵌**零代码 `allowedCourses` 配置生成器**）与 `PDFMathTranslate`。
- **完整 25 款实测开源工具库** (`#/directory`)
  - 全部仓库均于 `2026-12-14` 经 GitHub 实时核验存活（11 款北大专属 + 14 款大学生通用），支持范围/分级/关键词筛选，附产品选品说明。
- **需求测温（伪门实验）& 创业验证看板**
  - 首页底部内置 4 项 v2 候选需求投票与校园痛点征集表单；顶部「创业验证看板」实时展示本机 `localStorage` 交互转化率、排行榜、课堂演示模拟样本注入与 CSV / JSON 导出。

## 技术栈

- React 19 + TypeScript (`strict` + `verbatimModuleSyntax`)
- Vite 6（配置相对路径 `base: './'` + 哈希路由，直接适配 GitHub Pages 子路径部署）
- Tailwind CSS v4 + Lucide React
- 全站零外链字体与零服务端依赖

## 本地开发与构建

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发服务器
npm run dev

# 3. TypeScript 严格类型检查
npm run typecheck

# 4. 生产构建（输出到 dist/，可直接部署 GitHub Pages）
npm run build

# 5. 本地预览生产构建产物
npm run preview
```
