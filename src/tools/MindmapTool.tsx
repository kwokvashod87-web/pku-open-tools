import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  ExternalLink,
  FileCode,
  Image as ImageIcon,
  Maximize2,
  Network,
  Sparkles,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Transformer } from 'markmap-lib';
import { Markmap, deriveOptions, globalCSS } from 'markmap-view';
import type { BuiltInToolProps } from '../types';
import { trackEvent } from '../utils/analytics';
import { triggerBlobDownload } from './study/pdfHelpers';

interface MindmapPreset {
  id: string;
  label: string;
  shortLabel: string;
  courseTag: string;
  markdown: string;
}

const PKU_MINDMAP_PRESETS: readonly MindmapPreset[] = [
  {
    id: 'microeconomics',
    label: '《微观经济学》期末核心考点',
    shortLabel: '微观经济学',
    courseTag: '经管高频',
    markdown: `# 《微观经济学》期末核心考点

## 1. 消费者选择理论
- 偏好与效用函数
  - 完备性、传递性、单调性、严格凸性
  - 边际替代率递减：MRS = MUx / MUy
- 效用最大化均衡
  - 内点解条件：MRS = Px / Py 且花光预算
  - 角点解：完全替代品与拟线性偏好
- 斯勒茨基分解（必考作图）
  - 替代效应：恒与价格变动反方向
  - 收入效应：正常品 / 低档品 / 吉芬商品

## 2. 生产者与成本曲线
- 短期与长期生产
  - 边际报酬递减律与三阶段划分
  - 规模报酬：递增 / 不变 / 递减
- 成本曲线几何关系
  - SMC 穿过 SAC 与 AVC 的最低点
  - 长期平均成本 LAC 是短期 SAC 的包络线

## 3. 市场结构对比
- 完全竞争市场
  - 短期均衡：P = SMC，停业点 P < min AVC
  - 长期均衡：经济利润为零（P = min LAC）
- 完全垄断与价格歧视
  - 均衡条件：MR = MC，勒纳指数 L = -1 / ε
  - 一级（完全）/ 二级（非线性）/ 三级（分市场）歧视
- 寡头博弈模型
  - 古诺（产量同时决策）与斯塔克伯格（先动优势）
  - 伯特兰（价格竞争）与纳什均衡求解

## 4. 一般均衡与市场失灵
- 福利经济学两大定理
  - 第一定理：竞争均衡 ⇒ 帕累托最优
  - 第二定理：适当再分配可实现任意帕累托最优
- 市场失灵与矫正
  - 外部性：庇古税 vs 科斯定理（产权明晰）
  - 公共品：非排他性、非竞争性与搭便车
  - 信息不对称：逆向选择（柠檬市场）与道德风险
`,
  },
  {
    id: 'modern-chinese-history',
    label: '《中国近现代史纲要》关键时间脉络',
    shortLabel: '近现代史纲要',
    courseTag: '全校必修',
    markdown: `# 《中国近现代史纲要》关键时间脉络

## 1. 旧民主主义革命（1840–1919）
- 列强入侵与社会性质剧变
  - 1840 鸦片战争：《南京条约》与半殖民地半封建社会开端
  - 1895 甲午战败：《马关条约》与民族意识全面觉醒
  - 1901 《辛丑条约》：完全陷入半殖民地半封建深渊
- 早期救亡探索（均未成功）
  - 太平天国：《天朝田亩制度》与《资政新篇》
  - 洋务运动：「中体西用」，创办近代军事与民用工业
  - 戊戌维新（1898）：百日维新与思想启蒙
  - 辛亥革命（1911）：推翻帝制，建立中华民国

## 2. 新民主主义革命（1919–1949）
- 觉醒与建党
  - 1919 五四运动：北大红楼出发，工人阶级登上历史舞台
  - 1921 中共一大：开天辟地的大事变
- 土地革命与长征
  - 1927 南昌起义、秋收起义与井冈山「工农武装割据」
  - 1935 遵义会议：挽救党和红军的生死攸关转折点
- 抗日战争（1931–1945）
  - 抗日民族统一战线与持久战战略总方针
  - 1945 抗战胜利：近代以来第一次完全胜利
- 解放战争（1946–1949）
  - 土地改革与辽沈、淮海、平津三大战役
  - 1949.10.1 新中国成立：民族独立与人民解放

## 3. 社会主义改造与建设探索（1949–1978）
- 巩固政权与恢复经济
  - 抗美援朝、土地改革完成、「一五」计划起步
- 社会主义基本制度确立（1956）
  - 农业、手工业、资本主义工商业三大改造完成
  - 中共八大：正确分析国内主要矛盾
- 曲折探索与工业奠基
  - 建立独立完整的工业体系与「两弹一星」科技突破

## 4. 改革开放与新时代（1978–今）
- 伟大历史转折
  - 1978 十一届三中全会：工作重心转移与改革开放启动
  - 农村家庭联产承包责任制与经济特区设立
- 市场经济体制确立
  - 1992 南方谈话与中共十四大确立社会主义市场经济目标
  - 2001 加入 WTO：深度融入全球经济体系
- 中国式现代化与高质量发展
  - 全面建成小康社会与科技自立自强新阶段
`,
  },
  {
    id: 'entrepreneurship-mvp',
    label: '《创业思维》MVP 精益验证框架',
    shortLabel: '创业思维 MVP',
    courseTag: '课程实战',
    markdown: `# 《创业思维》MVP 精益验证框架

## 1. 痛点洞察与用户画像
- 锁定真实高频场景
  - 聚焦北大非 CS 本科生（文社经管与低年级）
  - 紧扣期末周、出分季、选课周三大强需求窗口
- 找准「隐性门槛」而非只看功能
  - GitHub 英文 README、命令行、Python 环境配置劝退普通同学
  - 「开源宝藏很多，但同学用不上」是典型供需错配

## 2. 解决方案与三层裁剪原则
- A 类（纯前端网页即点即用）
  - 零后端成本、零校园账密提交、敏感文件本地不上传
  - 首发 5 款核心工具：绩点、课表 ICS、PDF、论文急救、导图
- C 类（小白避坑引导卡）
  - 对插件/油猴/桌面端不强行重造轮子
  - 提供中文 5 步安装图解 + 高频避坑 + 一键配置生成
- B 类（重后端工具克制留白）
  - 3 天 MVP 坚决不背服务器运维债务，先收录到完整工具库

## 3. 精益验证指标与实验设计
- 行为埋点闭环（本地透明记录）
  - 核心指标 1：A 类内置工具「打开 → 完成导出」转化率
  - 核心指标 2：C 类避坑指南「查看 → 外链直达」点击率
- 假门测试（Fake Door）排定 v2 优先级
  - 放 4 个高呼声候选需求，用真实投票代替拍脑袋决策
  - 配套「痛点一句话征集」收集定性原声反馈

## 4. 校园冷启动与迭代飞轮
- 种子用户两轮测验
  - 第 1 轮：找 10 位不同院系同学盲测，记录卡点与首次完成耗时
  - 第 2 轮：依据看板转化数据与假门投票结果打磨 v2
- 开源生态正循环
  - 所有工具清晰标注原作者与 GitHub 链接，尊重开源社区
  - 纯静态托管于 GitHub Pages，长期零成本可持续维护
`,
  },
];

const PKU_BRANCH_COLORS = [
  '#8B1A1A', // PKU Crimson
  '#0F766E', // Academic Teal
  '#B45309', // Warm Amber
  '#4338CA', // Deep Indigo
  '#6D28D9', // Editorial Plum
  '#334155', // Slate Ink
];

const sharedTransformer = new Transformer();

const EXPORT_FALLBACK_CSS = `
svg {
  background-color: #FFFFFF;
  color: #18181B;
  --markmap-circle-open-bg: #FFFFFF;
  --markmap-text-color: #18181B;
  --markmap-code-bg: #F3F1EC;
  --markmap-code-color: #8B1A1A;
  --markmap-a-color: #8B1A1A;
  --markmap-a-hover-color: #6E1313;
  --markmap-font: 400 15px/22px -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
}
.markmap-foreign {
  font: var(--markmap-font);
  color: #18181B;
}
.markmap-foreign div {
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
  color: #18181B;
}
`;

function buildStandaloneSvgString(
  svgEl: SVGSVGElement,
  mm: Markmap,
): { svgString: string; width: number; height: number } {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  const rect = mm.state.rect;
  const hasValidRect =
    rect &&
    Number.isFinite(rect.x1) &&
    Number.isFinite(rect.x2) &&
    Number.isFinite(rect.y1) &&
    Number.isFinite(rect.y2) &&
    rect.x2 > rect.x1 &&
    rect.y2 > rect.y1;

  const pad = 40;
  let width = 1200;
  let height = 720;
  let offsetX = pad;
  let offsetY = pad;

  if (hasValidRect) {
    width = Math.max(480, Math.ceil(rect.x2 - rect.x1 + pad * 2));
    height = Math.max(300, Math.ceil(rect.y2 - rect.y1 + pad * 2));
    offsetX = pad - rect.x1;
    offsetY = pad - rect.y1;
  } else {
    const bbox = svgEl.getBoundingClientRect();
    width = Math.max(480, Math.ceil(bbox.width || 960));
    height = Math.max(300, Math.ceil(bbox.height || 600));
  }

  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  clone.style.backgroundColor = '#FFFFFF';

  // Ensure style block contains globalCSS + Markmap scoped styles + crisp system font vars
  let styleEl: Element | null = clone.querySelector('style');
  if (!styleEl) {
    const createdStyle = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    clone.insertBefore(createdStyle, clone.firstChild);
    styleEl = createdStyle;
  }
  const mmCss = mm.getStyleContent();
  styleEl.textContent = `${globalCSS}\n${mmCss}\n${EXPORT_FALLBACK_CSS}`;

  // Normalize top-level <g> transform so the full tree sits neatly inside viewBox
  const mainG = clone.querySelector('g');
  if (mainG && hasValidRect) {
    mainG.setAttribute('transform', `translate(${offsetX.toFixed(1)}, ${offsetY.toFixed(1)})`);
  }

  // Insert solid white paper background rectangle behind the graph
  const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bgRect.setAttribute('x', '0');
  bgRect.setAttribute('y', '0');
  bgRect.setAttribute('width', String(width));
  bgRect.setAttribute('height', String(height));
  bgRect.setAttribute('fill', '#FFFFFF');
  if (mainG) {
    clone.insertBefore(bgRect, mainG);
  } else {
    clone.appendChild(bgRect);
  }

  // Ensure every foreignObject is visible (opacity=1) and its HTML children carry XHTML xmlns
  clone.querySelectorAll('foreignObject').forEach((fo) => {
    const htmlFo = fo as SVGForeignObjectElement;
    htmlFo.style.opacity = '1';
    if (htmlFo.firstElementChild) {
      htmlFo.firstElementChild.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    }
  });

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  return { svgString, width, height };
}

function countMarkdownOutlineStats(md: string): {
  headings: number;
  bullets: number;
  lines: number;
} {
  const lines = md.split(/\r?\n/).filter((l) => l.trim().length > 0);
  let headings = 0;
  let bullets = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^#{1,6}\s+/.test(trimmed)) headings += 1;
    else if (/^[-*+]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) bullets += 1;
  }
  return { headings, bullets, lines: lines.length };
}

export function MindmapTool({ onBack }: BuiltInToolProps) {
  const [activePresetId, setActivePresetId] = useState<string>(PKU_MINDMAP_PRESETS[0].id);
  const [markdown, setMarkdown] = useState<string>(PKU_MINDMAP_PRESETS[0].markdown);
  const [expandLevel, setExpandLevel] = useState<number>(-1);
  const [renderVersion, setRenderVersion] = useState<number>(0);

  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportingPng, setExportingPng] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const mmRef = useRef<Markmap | null>(null);

  const isEmpty = markdown.trim().length === 0;
  const outlineStats = useMemo(() => countMarkdownOutlineStats(markdown), [markdown]);

  const markmapOptions = useMemo(
    () =>
      deriveOptions({
        color: PKU_BRANCH_COLORS,
        colorFreezeLevel: 2,
        duration: 280,
        maxWidth: 320,
        paddingX: 14,
        spacingHorizontal: 76,
        spacingVertical: 8,
        fitRatio: 0.92,
        initialExpandLevel: -1,
      }),
    [],
  );

  // Mount & cleanly destroy Markmap instance (React 19 StrictMode safe)
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const mm = Markmap.create(svgEl, {
      ...markmapOptions,
      embedGlobalCSS: true,
    });
    mmRef.current = mm;

    return () => {
      mmRef.current = null;
      try {
        mm.destroy();
      } catch {
        // Ignore teardown issues if DOM node is already detached
      }
      while (svgEl.firstChild) {
        svgEl.removeChild(svgEl.firstChild);
      }
    };
  }, [markmapOptions]);

  // Update Markmap data whenever markdown, expandLevel, or explicit relayout changes
  useEffect(() => {
    const mm = mmRef.current;
    if (!mm) return;

    if (isEmpty) {
      void mm.setData({ content: '', children: [] });
      return;
    }

    let cancelled = false;
    try {
      const { root } = sharedTransformer.transform(markdown);
      void mm
        .setData(root, { initialExpandLevel: expandLevel })
        .then(() => {
          if (!cancelled && mmRef.current === mm) {
            return mm.fit();
          }
          return undefined;
        })
        .catch(() => {
          // Safe guard against teardown race
        });
    } catch (err) {
      setExportError(
        err instanceof Error ? `Markdown 解析失败：${err.message}` : 'Markdown 解析失败。',
      );
    }

    return () => {
      cancelled = true;
    };
  }, [markdown, expandLevel, renderVersion, isEmpty]);

  const handleSelectPreset = (preset: MindmapPreset) => {
    setActivePresetId(preset.id);
    setMarkdown(preset.markdown);
    setExpandLevel(-1);
    setRenderVersion((v) => v + 1);
    setExportError(null);
    setExportNotice(`已载入预设大纲：${preset.label}`);
    trackEvent('tool_complete', 'mindmap', `切换复习预设：${preset.shortLabel}`, {
      action: 'preset_switch',
      presetId: preset.id,
    });
  };

  const handleFit = useCallback(() => {
    const mm = mmRef.current;
    if (mm && !isEmpty) {
      void mm.fit();
    }
  }, [isEmpty]);

  const handleZoom = useCallback(
    (factor: number) => {
      const mm = mmRef.current;
      if (mm && !isEmpty) {
        void mm.rescale(factor);
      }
    },
    [isEmpty],
  );

  const handleSetExpandLevel = (level: number) => {
    setExpandLevel(level);
    setRenderVersion((v) => v + 1);
  };

  const handleDownloadSvg = () => {
    setExportError(null);
    const svgEl = svgRef.current;
    const mm = mmRef.current;
    if (!svgEl || !mm || isEmpty) {
      setExportError('当前画布为空，请先输入或选择一份复习大纲。');
      return;
    }
    try {
      const { svgString } = buildStandaloneSvgString(svgEl, mm);
      const blob = new Blob([svgString], {
        type: 'image/svg+xml;charset=utf-8',
      });
      triggerBlobDownload(blob, `pku-mindmap-${activePresetId || 'custom'}.svg`);
      trackEvent('tool_complete', 'mindmap', '导出高清SVG导图', {
        action: 'export_svg',
        nodes: outlineStats.headings + outlineStats.bullets,
      });
      setExportNotice('已导出高清矢量 SVG，放大任意倍数不失真，可直接插入 PPT 或文档！');
    } catch (err) {
      setExportError(err instanceof Error ? `导出 SVG 失败：${err.message}` : '导出 SVG 失败。');
    }
  };

  const handleDownloadPng = async () => {
    setExportError(null);
    const svgEl = svgRef.current;
    const mm = mmRef.current;
    if (!svgEl || !mm || isEmpty) {
      setExportError('当前画布为空，请先输入或选择一份复习大纲。');
      return;
    }

    setExportingPng(true);
    try {
      const { svgString, width, height } = buildStandaloneSvgString(svgEl, mm);
      const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.decoding = 'async';
        image.onload = () => resolve(image);
        image.onerror = () =>
          reject(new Error('浏览器未能将 SVG 光栅化为 PNG，建议先使用「下载高清 SVG」。'));
        image.src = dataUrl;
      });

      // Render crisp 2x PNG while capping max canvas side at 4096px for browser memory safety
      const desiredScale = 2;
      const maxDim = 4096;
      const scale = Math.min(
        desiredScale,
        maxDim / Math.max(width, height, 1),
      );

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('无法初始化浏览器画布上下文。');
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const pngBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => {
          if (result) resolve(result);
          else reject(new Error('生成 PNG 图片数据失败。'));
        }, 'image/png');
      });

      triggerBlobDownload(pngBlob, `pku-mindmap-${activePresetId || 'custom'}-2x.png`);
      trackEvent('tool_complete', 'mindmap', '导出高清PNG导图', {
        action: 'export_png',
        width: canvas.width,
        height: canvas.height,
      });
      setExportNotice(
        `已导出 2x 高清白底 PNG（${canvas.width}×${canvas.height}），可直接发微信或导入平板背书！`,
      );
    } catch (err) {
      setExportError(err instanceof Error ? err.message : '导出 PNG 失败。');
    } finally {
      setExportingPng(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & PKU Review Presets */}
      <div className="pku-surface rounded-2xl p-6 sm:p-7">
        <div className="space-y-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted transition hover:text-pku"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回未名工具箱首页
            </button>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium pku-badge-a">
              <Network className="h-3.5 w-3.5" />
              A 类 · 浏览器即点即用
            </span>
            <span className="rounded-full border border-border bg-paper px-3 py-1 text-xs text-ink-secondary">
              不限节点数量 · 无水印免费导出 SVG / 2x 高清 PNG · 笔记全程留在本地
            </span>
          </div>
          <h1 className="font-serif text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            AI 复习大纲秒变思维导图
          </h1>
          <p className="max-w-2xl text-sm text-ink-secondary">
            把 ChatGPT / DeepSeek / 课堂笔记整理的 Markdown 标题与列表直接粘贴到左侧，右侧实时生成可点击折叠、可缩放、可存图的复习导图。
          </p>
        </div>

        <div className="pku-editorial-rule my-5" />

        {/* 3 One-Click PKU Review Presets */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
            <Sparkles className="h-3.5 w-3.5 text-pku" />
            <span>一键填入北大期末复习大纲预设：</span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {PKU_MINDMAP_PRESETS.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`flex cursor-pointer flex-col items-start rounded-xl border px-4 py-3 text-left transition ${
                    active
                      ? 'border-pku bg-pku-soft/75 shadow-xs'
                      : 'border-border bg-paper/70 hover:border-border-strong hover:bg-white'
                  }`}
                >
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      active
                        ? 'bg-pku text-white'
                        : 'bg-paper-subtle text-ink-muted'
                    }`}
                  >
                    {preset.courseTag}
                  </span>
                  <span className="mt-1.5 text-sm font-semibold text-ink">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Notices */}
      {exportError && (
        <div className="flex items-start gap-2 rounded-xl border border-pku-border bg-pku-soft px-4 py-3 text-xs text-pku">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{exportError}</span>
        </div>
      )}
      {exportNotice && !exportError && (
        <div className="flex items-start gap-2 rounded-xl border border-tier-a-border bg-tier-a-soft px-4 py-3 text-xs text-tier-a">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{exportNotice}</span>
        </div>
      )}

      {/* Split-Pane Responsive Workbench */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Pane: Markdown Outline Editor */}
        <section className="pku-surface flex flex-col rounded-2xl p-5 lg:col-span-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-ink">Markdown 大纲输入</h2>
              <p className="text-[11px] text-ink-muted">
                用 <code className="font-mono"># / ##</code> 分级，用{' '}
                <code className="font-mono">- </code> 写要点 · 当前 {outlineStats.headings} 个标题 /{' '}
                {outlineStats.bullets} 条要点
              </p>
            </div>
            {!isEmpty && (
              <button
                type="button"
                onClick={() => {
                  setActivePresetId('custom');
                  setMarkdown('');
                  setExportNotice(null);
                  setExportError(null);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1 text-xs text-ink-muted hover:border-pku-border hover:text-pku"
              >
                <Trash2 className="h-3.5 w-3.5" />
                清空
              </button>
            )}
          </div>

          <textarea
            value={markdown}
            onChange={(e) => {
              setActivePresetId('custom');
              setMarkdown(e.target.value);
              setExportError(null);
            }}
            spellCheck={false}
            rows={20}
            placeholder={`# 课程复习主题\n\n## 第一章 核心概念\n- 要点 1\n- 要点 2\n  - 补充细节`}
            className="min-h-[420px] flex-1 resize-y rounded-xl border border-border-strong bg-paper/50 p-3.5 font-mono text-xs leading-relaxed text-ink focus:border-pku focus:bg-white focus:outline-none lg:min-h-[540px]"
          />

          <p className="mt-2.5 text-[11px] text-ink-muted">
            小技巧：让 AI 输出「请用 Markdown 标题和无序列表总结本课考点」，直接复制进来就能秒变导图。
          </p>
        </section>

        {/* Right Pane: Interactive Markmap Canvas + Toolbar */}
        <section className="pku-surface flex flex-col rounded-2xl p-5 lg:col-span-7">
          {/* Canvas Toolbar */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleFit}
                disabled={isEmpty}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition hover:border-pku hover:text-pku disabled:opacity-40"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                适应画布 (Fit)
              </button>
              <button
                type="button"
                onClick={() => handleZoom(1.25)}
                disabled={isEmpty}
                aria-label="放大"
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition hover:border-pku hover:text-pku disabled:opacity-40"
              >
                <ZoomIn className="h-3.5 w-3.5" />
                放大
              </button>
              <button
                type="button"
                onClick={() => handleZoom(0.8)}
                disabled={isEmpty}
                aria-label="缩小"
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition hover:border-pku hover:text-pku disabled:opacity-40"
              >
                <ZoomOut className="h-3.5 w-3.5" />
                缩小
              </button>
              <button
                type="button"
                onClick={() => handleSetExpandLevel(-1)}
                disabled={isEmpty}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-40 ${
                  expandLevel === -1
                    ? 'border-tier-a-border bg-tier-a-soft text-tier-a'
                    : 'border-border bg-white text-ink-secondary hover:border-pku hover:text-pku'
                }`}
              >
                <ChevronsUpDown className="h-3.5 w-3.5" />
                全部展开
              </button>
              <button
                type="button"
                onClick={() => handleSetExpandLevel(2)}
                disabled={isEmpty}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-40 ${
                  expandLevel === 2
                    ? 'border-tier-a-border bg-tier-a-soft text-tier-a'
                    : 'border-border bg-white text-ink-secondary hover:border-pku hover:text-pku'
                }`}
              >
                <ChevronsDownUp className="h-3.5 w-3.5" />
                仅看前两级
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleDownloadSvg}
                disabled={isEmpty}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-pku-border bg-pku-soft px-3 py-1.5 text-xs font-semibold text-pku transition hover:bg-pku hover:text-white disabled:opacity-40"
              >
                <FileCode className="h-3.5 w-3.5" />
                下载高清 SVG
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadPng()}
                disabled={isEmpty || exportingPng}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-pku px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-pku-hover disabled:opacity-40"
              >
                {exportingPng ? (
                  <>
                    <Download className="h-3.5 w-3.5 animate-pulse" />
                    渲染中...
                  </>
                ) : (
                  <>
                    <ImageIcon className="h-3.5 w-3.5" />
                    下载高清 PNG
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Interactive SVG Viewport */}
          <div className="relative min-h-[420px] flex-1 overflow-hidden rounded-xl border border-border bg-white lg:min-h-[540px]">
            <svg
              ref={svgRef}
              role="img"
              aria-label="交互式复习思维导图画布"
              className="h-full min-h-[420px] w-full lg:min-h-[540px]"
              style={{
                // Ensure consistent editorial typography inside markmap foreignObjects
                // while keeping pure white exportable canvas
                backgroundColor: '#FFFFFF',
              }}
            />
            {isEmpty && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-paper/90 p-6 text-center">
                <Network className="h-9 w-9 text-border-strong" />
                <p className="mt-3 text-sm font-semibold text-ink-secondary">
                  左侧还没有复习大纲内容
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  点击上方任意北大课程预设，或粘贴 Markdown 大纲即可实时生成思维导图。
                </p>
              </div>
            )}
          </div>

          <p className="mt-2.5 text-[11px] text-ink-muted">
            交互提示：滚轮缩放、鼠标拖动画布平移，点击任意分支末端圆点可单独折叠/展开该考点（方便遮挡自测背书）。
          </p>
        </section>
      </div>

      {/* Footer attribution */}
      <footer className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-paper-subtle/70 px-5 py-3.5 text-xs text-ink-secondary">
        <span>
          导图引擎基于开源项目{' '}
          <a
            href="https://github.com/markmap/markmap"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-ink underline decoration-border-strong underline-offset-2 hover:text-pku"
          >
            markmap/markmap
          </a>{' '}
          （markmap-lib + markmap-view）纯浏览器本地驱动。
        </span>
        <a
          href="https://markmap.js.org/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-pku hover:underline"
        >
          了解 Markmap 语法说明
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </footer>
    </div>
  );
}
