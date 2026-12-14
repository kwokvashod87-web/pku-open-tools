import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import JSZip from 'jszip';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Download,
  ExternalLink,
  FileArchive,
  FileImage,
  FilePlus2,
  FileText,
  Layers,
  Loader2,
  Lock,
  RotateCw,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { BuiltInToolProps } from '../types';
import { trackEvent } from '../utils/analytics';
import {
  createSamplePdfBytes,
  extractPdfPages,
  formatBytes,
  inspectPdfBuffer,
  mergePdfBuffers,
  parsePageRanges,
  rotatePdfPages,
  triggerBlobDownload,
} from './study/pdfHelpers';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

type PdfTabId = 'merge' | 'split' | 'rotate' | 'to-png';

interface LoadedPdfItem {
  id: string;
  name: string;
  size: number;
  pageCount: number;
  buffer: ArrayBuffer;
}

interface RenderedPagePreview {
  pageNumber: number;
  width: number;
  height: number;
  blob: Blob;
  previewCanvas: HTMLCanvasElement;
}

const MAX_SAFE_RENDER_PAGES = 30;

function stripPdfExt(name: string): string {
  return name.replace(/\.pdf$/i, '') || 'document';
}

function makeItemId(): string {
  return `pdf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function bytesToExactArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function PageCanvasThumbnail({
  sourceCanvas,
  pageNumber,
}: {
  sourceCanvas: HTMLCanvasElement;
  pageNumber: number;
}) {
  const hostRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const target = hostRef.current;
    if (!target) return;
    target.width = sourceCanvas.width;
    target.height = sourceCanvas.height;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(sourceCanvas, 0, 0);
  }, [sourceCanvas]);

  return (
    <canvas
      ref={hostRef}
      aria-label={`第 ${pageNumber} 页预览`}
      className="h-auto w-full rounded-lg border border-border bg-white shadow-xs"
    />
  );
}

export function PdfWorkbenchTool({ onBack }: BuiltInToolProps) {
  const [activeTab, setActiveTab] = useState<PdfTabId>('merge');

  // Shared status feedback
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Tab 1: Merge state
  const [mergeFiles, setMergeFiles] = useState<LoadedPdfItem[]>([]);

  // Tab 2: Split state
  const [splitFile, setSplitFile] = useState<LoadedPdfItem | null>(null);
  const [splitRangeInput, setSplitRangeInput] = useState<string>('1-2');

  // Tab 3: Rotate state
  const [rotateFile, setRotateFile] = useState<LoadedPdfItem | null>(null);
  const [rotateAngle, setRotateAngle] = useState<90 | 180 | 270>(90);
  const [rotateScope, setRotateScope] = useState<'all' | 'range'>('all');
  const [rotateRangeInput, setRotateRangeInput] = useState<string>('1');

  // Tab 4: PDF to PNG state
  const [pngFile, setPngFile] = useState<LoadedPdfItem | null>(null);
  const [pngScale, setPngScale] = useState<1.5 | 2>(1.5);
  const [pngIncludeAllPages, setPngIncludeAllPages] = useState<boolean>(false);
  const [renderedPages, setRenderedPages] = useState<RenderedPagePreview[]>([]);
  const [renderProgress, setRenderProgress] = useState<{
    done: number;
    total: number;
    running: boolean;
  }>({ done: 0, total: 0, running: false });

  // Dragging highlight state
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const clearAlerts = () => {
    setErrorMessage(null);
    setStatusMessage(null);
  };

  const loadFilesIntoActiveTab = useCallback(
    async (fileList: FileList | File[], targetTab: PdfTabId = activeTab) => {
      const files = Array.from(fileList).filter(
        (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name),
      );
      if (files.length === 0) {
        setErrorMessage('请选择标准的 .pdf 格式文件。');
        return;
      }

      clearAlerts();
      setBusyAction('正在读取 PDF 文件信息...');
      try {
        const parsed: LoadedPdfItem[] = [];
        for (const file of files) {
          const buffer = await file.arrayBuffer();
          const { pageCount } = await inspectPdfBuffer(buffer);
          parsed.push({
            id: makeItemId(),
            name: file.name,
            size: file.size,
            pageCount,
            buffer,
          });
        }

        if (targetTab === 'merge') {
          setMergeFiles((prev) => [...prev, ...parsed]);
          setStatusMessage(`已添加 ${parsed.length} 份 PDF，可直接拖动排序或合并导出。`);
        } else if (targetTab === 'split') {
          const first = parsed[0];
          setSplitFile(first);
          setSplitRangeInput(first.pageCount >= 2 ? `1-${Math.min(2, first.pageCount)}` : '1');
          setStatusMessage(`已载入《${first.name}》（共 ${first.pageCount} 页）。`);
        } else if (targetTab === 'rotate') {
          const first = parsed[0];
          setRotateFile(first);
          setRotateRangeInput(first.pageCount >= 2 ? '1, 2' : '1');
          setStatusMessage(`已载入《${first.name}》（共 ${first.pageCount} 页）。`);
        } else {
          const first = parsed[0];
          setPngIncludeAllPages(false);
          setPngFile(first);
          setStatusMessage(`已载入《${first.name}》（共 ${first.pageCount} 页），正在本地渲染高清预览...`);
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : '读取 PDF 失败，请确认文件未损坏。');
      } finally {
        setBusyAction(null);
      }
    },
    [activeTab],
  );

  const handleLoadSamplePdf = async () => {
    clearAlerts();
    setBusyAction('正在浏览器内存生成 3 页示例 PDF...');
    try {
      const bytes = await createSamplePdfBytes();
      const buffer = bytesToExactArrayBuffer(bytes);
      const makeSampleItem = (name: string): LoadedPdfItem => ({
        id: makeItemId(),
        name,
        size: bytes.byteLength,
        pageCount: 3,
        buffer: buffer.slice(0),
      });

      if (activeTab === 'merge') {
        if (mergeFiles.length === 0) {
          setMergeFiles([
            makeSampleItem('PKU-OpenBox-示例课件A.pdf'),
            makeSampleItem('PKU-OpenBox-示例课件B.pdf'),
          ]);
          setStatusMessage('已在本地生成 2 份 3 页示例 PDF，可直接体验上下排序与一键合并！');
        } else {
          setMergeFiles((prev) => [
            ...prev,
            makeSampleItem(`PKU-OpenBox-示例第${prev.length + 1}份.pdf`),
          ]);
          setStatusMessage('已追加 1 份 3 页示例 PDF 到合并队列。');
        }
      } else if (activeTab === 'split') {
        setSplitFile(makeSampleItem('PKU-OpenBox-3页示例.pdf'));
        setSplitRangeInput('1, 3');
        setStatusMessage('已生成 3 页示例 PDF，默认填入“1, 3”方便立即体验提取拆分！');
      } else if (activeTab === 'rotate') {
        setRotateFile(makeSampleItem('PKU-OpenBox-3页示例.pdf'));
        setRotateRangeInput('2');
        setStatusMessage('已生成 3 页示例 PDF，可直接体验整份或指定页旋转导出！');
      } else {
        setPngIncludeAllPages(false);
        setPngFile(makeSampleItem('PKU-OpenBox-3页示例.pdf'));
        setStatusMessage('已生成 3 页示例 PDF，正在渲染每页高清 PNG 预览...');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '生成示例 PDF 失败。');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void loadFilesIntoActiveTab(e.target.files);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void loadFilesIntoActiveTab(e.dataTransfer.files);
    }
  };

  // Merge operations
  const moveMergeItem = (index: number, delta: -1 | 1) => {
    setMergeFiles((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const removeMergeItem = (id: string) => {
    setMergeFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const handleMergeDownload = async () => {
    if (mergeFiles.length < 2) {
      setErrorMessage('合并至少需要 2 份 PDF 文件（可点击右上角生成示例 PDF 试玩）。');
      return;
    }
    clearAlerts();
    setBusyAction('正在本地合并 PDF 页面...');
    try {
      const { bytes, totalPages } = await mergePdfBuffers(
        mergeFiles.map((item) => item.buffer),
      );
      const blob = new Blob([bytesToExactArrayBuffer(bytes)], {
        type: 'application/pdf',
      });
      triggerBlobDownload(blob, 'merged-pku-openbox.pdf');
      trackEvent('tool_complete', 'pdf', 'PDF合并导出', {
        action: 'merge',
        files: mergeFiles.length,
        pages: totalPages,
      });
      setStatusMessage(
        `合并成功！共 ${mergeFiles.length} 份文件、${totalPages} 页，已下载 merged-pku-openbox.pdf。`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '合并 PDF 失败。');
    } finally {
      setBusyAction(null);
    }
  };

  // Split validation & action
  const splitValidation = useMemo(() => {
    if (!splitFile) return null;
    return parsePageRanges(splitRangeInput, splitFile.pageCount);
  }, [splitFile, splitRangeInput]);

  const handleSplitDownload = async () => {
    if (!splitFile || !splitValidation || !splitValidation.ok) {
      setErrorMessage(splitValidation && !splitValidation.ok ? splitValidation.error : '请先上传 PDF 文件。');
      return;
    }
    clearAlerts();
    setBusyAction('正在提取指定页面...');
    try {
      const bytes = await extractPdfPages(splitFile.buffer, splitValidation.pages);
      const filename = `${stripPdfExt(splitFile.name)}-extracted.pdf`;
      const blob = new Blob([bytesToExactArrayBuffer(bytes)], {
        type: 'application/pdf',
      });
      triggerBlobDownload(blob, filename);
      trackEvent('tool_complete', 'pdf', 'PDF拆分提取', {
        action: 'split',
        pages: splitValidation.pages.length,
      });
      setStatusMessage(
        `已成功提取 ${splitValidation.pages.length} 页（${splitValidation.normalized}），下载为 ${filename}。`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '提取页面失败。');
    } finally {
      setBusyAction(null);
    }
  };

  // Rotate validation & action
  const rotateValidation = useMemo(() => {
    if (!rotateFile || rotateScope === 'all') return null;
    return parsePageRanges(rotateRangeInput, rotateFile.pageCount);
  }, [rotateFile, rotateScope, rotateRangeInput]);

  const handleRotateDownload = async () => {
    if (!rotateFile) {
      setErrorMessage('请先上传需要旋转的 PDF 文件。');
      return;
    }
    if (rotateScope === 'range' && (!rotateValidation || !rotateValidation.ok)) {
      setErrorMessage(
        rotateValidation && !rotateValidation.ok
          ? rotateValidation.error
          : '请输入要旋转的页码范围。',
      );
      return;
    }
    clearAlerts();
    setBusyAction('正在旋转 PDF 页面...');
    try {
      const target: 'all' | number[] =
        rotateScope === 'all' ? 'all' : rotateValidation!.pages;
      const bytes = await rotatePdfPages(rotateFile.buffer, rotateAngle, target);
      const filename = `${stripPdfExt(rotateFile.name)}-rotated-${rotateAngle}.pdf`;
      const blob = new Blob([bytesToExactArrayBuffer(bytes)], {
        type: 'application/pdf',
      });
      triggerBlobDownload(blob, filename);
      trackEvent('tool_complete', 'pdf', 'PDF页面旋转', {
        action: 'rotate',
        angle: rotateAngle,
        pages: target === 'all' ? rotateFile.pageCount : target.length,
      });
      setStatusMessage(
        `旋转完成（顺时针 ${rotateAngle}°），已下载 ${filename}。`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '页面旋转失败。');
    } finally {
      setBusyAction(null);
    }
  };

  // PDF -> PNG live rendering via pdfjs-dist with strict cancellation & cleanup
  useEffect(() => {
    if (activeTab !== 'to-png' || !pngFile) {
      return;
    }

    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let pdfDoc: pdfjsLib.PDFDocumentProxy | null = null;
    let currentRenderTask: pdfjsLib.RenderTask | null = null;

    const runRender = async () => {
      const maxToRender = pngIncludeAllPages
        ? pngFile.pageCount
        : Math.min(pngFile.pageCount, MAX_SAFE_RENDER_PAGES);

      setRenderedPages([]);
      setErrorMessage(null);
      setRenderProgress({ done: 0, total: maxToRender, running: true });

      try {
        loadingTask = pdfjsLib.getDocument({
          data: new Uint8Array(pngFile.buffer.slice(0)),
        });
        pdfDoc = await loadingTask.promise;
        if (cancelled) return;

        const actualTotal = pngIncludeAllPages
          ? pdfDoc.numPages
          : Math.min(pdfDoc.numPages, MAX_SAFE_RENDER_PAGES);

        const nextPages: RenderedPagePreview[] = [];

        for (let pageNum = 1; pageNum <= actualTotal; pageNum += 1) {
          if (cancelled) break;
          const page = await pdfDoc.getPage(pageNum);
          if (cancelled) {
            page.cleanup();
            break;
          }

          const viewport = page.getViewport({ scale: pngScale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(viewport.width));
          canvas.height = Math.max(1, Math.floor(viewport.height));

          const renderTask = page.render({ canvas, viewport });
          currentRenderTask = renderTask;
          await renderTask.promise;
          currentRenderTask = null;
          page.cleanup();

          if (cancelled) break;

          const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob((result) => {
              if (result) resolve(result);
              else reject(new Error(`第 ${pageNum} 页转换为 PNG 失败。`));
            }, 'image/png');
          });

          if (cancelled) break;

          nextPages.push({
            pageNumber: pageNum,
            width: canvas.width,
            height: canvas.height,
            blob,
            previewCanvas: canvas,
          });

          setRenderedPages([...nextPages]);
          setRenderProgress({ done: pageNum, total: actualTotal, running: true });
        }

        if (!cancelled) {
          setRenderProgress({
            done: actualTotal,
            total: actualTotal,
            running: false,
          });
          setStatusMessage(
            `已本地渲染 ${actualTotal} 页高清 PNG（${pngScale}x），支持单页下载或一键打包 ZIP。`,
          );
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err);
          if (!/cancel/i.test(msg)) {
            setErrorMessage(`PDF 渲染 PNG 失败：${msg}`);
          }
          setRenderProgress((prev) => ({ ...prev, running: false }));
        }
      } finally {
        if (pdfDoc) {
          try {
            await pdfDoc.destroy();
          } catch {
            // Ignore cleanup errors on already-destroyed document
          }
        }
      }
    };

    void runRender();

    return () => {
      cancelled = true;
      if (currentRenderTask) {
        try {
          currentRenderTask.cancel();
        } catch {
          // Ignore cancellation errors
        }
      }
      if (loadingTask) {
        void loadingTask.destroy().catch(() => {});
      }
    };
  }, [activeTab, pngFile, pngScale, pngIncludeAllPages]);

  const handleDownloadSinglePng = (page: RenderedPagePreview) => {
    if (!pngFile) return;
    const filename = `${stripPdfExt(pngFile.name)}-p${String(page.pageNumber).padStart(2, '0')}.png`;
    triggerBlobDownload(page.blob, filename);
    trackEvent('tool_complete', 'pdf', 'PDF单页转PNG下载', {
      action: 'single_png',
      page: page.pageNumber,
      scale: pngScale,
    });
  };

  const handleDownloadAllZip = async () => {
    if (!pngFile || renderedPages.length === 0) return;
    clearAlerts();
    setBusyAction('正在打包全部 PNG 为 ZIP 压缩包...');
    try {
      const zip = new JSZip();
      const base = stripPdfExt(pngFile.name);
      for (const page of renderedPages) {
        const name = `${base}-p${String(page.pageNumber).padStart(3, '0')}.png`;
        zip.file(name, page.blob);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const zipName = `${base}-png-${pngScale}x.zip`;
      triggerBlobDownload(zipBlob, zipName);
      trackEvent('tool_complete', 'pdf', 'PDF转PNG打包ZIP', {
        action: 'zip_png',
        pages: renderedPages.length,
        scale: pngScale,
      });
      setStatusMessage(
        `已打包 ${renderedPages.length} 张高清 PNG，下载为 ${zipName}。`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '打包 ZIP 失败。');
    } finally {
      setBusyAction(null);
    }
  };

  const tabs: {
    id: PdfTabId;
    label: string;
    shortDesc: string;
    icon: typeof Layers;
  }[] = [
    { id: 'merge', label: '合并 PDF', shortDesc: '多份课件合为一份', icon: Layers },
    { id: 'split', label: '拆分 / 提取', shortDesc: '按页码范围提取', icon: Scissors },
    { id: 'rotate', label: '页面旋转', shortDesc: '修正横屏扫描件', icon: RotateCw },
    { id: 'to-png', label: 'PDF 转高清图', shortDesc: '逐页 PNG + ZIP', icon: FileImage },
  ];

  const totalMergePages = mergeFiles.reduce((sum, item) => sum + item.pageCount, 0);
  const totalMergeSize = mergeFiles.reduce((sum, item) => sum + item.size, 0);

  return (
    <div className="space-y-6">
      {/* Header & Local Privacy Banner */}
      <div className="pku-surface rounded-2xl p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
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
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium pku-badge-a">
                <FileText className="h-3.5 w-3.5" />
                A 类 · 浏览器即点即用
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-tier-a-border bg-tier-a-soft px-3 py-1 text-xs font-semibold text-tier-a">
                <Lock className="h-3.5 w-3.5" />
                🔒 100% 浏览器本地处理，含学号/论文草稿的 PDF 绝不上传任何服务器
              </span>
            </div>
            <h1 className="font-serif text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              本地 PDF 轻处理（4 合 1）
            </h1>
            <p className="max-w-2xl text-sm text-ink-secondary">
              免费无水印、不限次数，覆盖合并课件、拆分作业页、旋转扫描件和 PDF 转高清图片打包，断网也能直接用。
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleLoadSamplePdf()}
            disabled={Boolean(busyAction)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-pku-border bg-pku-soft px-4 py-2.5 text-sm font-semibold text-pku transition hover:bg-pku hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            生成 3 页示例 PDF 立即试玩
          </button>
        </div>

        <div className="pku-editorial-rule my-5" />

        {/* 4-in-1 Tab Bar */}
        <div
          role="tablist"
          aria-label="PDF 处理功能切换"
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(tab.id);
                  clearAlerts();
                }}
                className={`flex cursor-pointer flex-col items-start rounded-xl border p-3.5 text-left transition ${
                  active
                    ? 'border-pku bg-pku-soft/70 text-pku shadow-xs'
                    : 'border-border bg-paper/70 text-ink-secondary hover:border-border-strong hover:bg-white'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className={`h-4 w-4 ${active ? 'text-pku' : 'text-ink-muted'}`} />
                  <span className="text-sm font-semibold text-ink">{tab.label}</span>
                </div>
                <span className="mt-1 text-xs text-ink-muted">{tab.shortDesc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback Alerts */}
      {busyAction && (
        <div className="flex items-center gap-2.5 rounded-xl border border-tier-a-border bg-tier-a-soft px-4 py-3 text-sm text-tier-a">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{busyAction}</span>
        </div>
      )}
      {errorMessage && (
        <div className="flex items-start gap-2.5 rounded-xl border border-pku-border bg-pku-soft px-4 py-3 text-sm text-pku">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
      {statusMessage && !errorMessage && (
        <div className="flex items-start gap-2.5 rounded-xl border border-tier-a-border bg-tier-a-soft px-4 py-3 text-sm text-tier-a">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Hidden shared file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple={activeTab === 'merge'}
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Shared Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${
          isDragging
            ? 'border-pku bg-pku-soft/60'
            : 'border-border-strong bg-white hover:border-pku/60 hover:bg-paper-subtle/60'
        }`}
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-paper-subtle text-pku">
          <Upload className="h-5 w-5" />
        </div>
        <p className="mt-3 text-sm font-semibold text-ink">
          {activeTab === 'merge'
            ? '点击选择或拖入多份 PDF 文件（支持继续追加）'
            : '点击选择或拖入 1 份 PDF 文件'}
        </p>
        <p className="mt-1 text-xs text-ink-muted">
          所有文件均在你的浏览器内存中读取，不会经过任何外部服务器 · 手头没文件？点右上角「生成 3 页示例 PDF」即可试玩
        </p>
      </div>

      {/* TAB 1: MERGE */}
      {activeTab === 'merge' && (
        <section className="pku-surface rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-ink">待合并队列</h2>
              <p className="text-xs text-ink-muted">
                按从上到下的顺序拼接所有页面，点击箭头可微调先后次序。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-xs font-medium text-ink-secondary transition hover:border-border-strong hover:text-ink"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                继续添加 PDF
              </button>
              {mergeFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMergeFiles([]);
                    clearAlerts();
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-white px-3 py-1.5 text-xs font-medium text-ink-muted transition hover:border-pku-border hover:text-pku"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  清空列表
                </button>
              )}
            </div>
          </div>

          {mergeFiles.length === 0 ? (
            <div className="rounded-xl border border-border bg-paper px-5 py-8 text-center text-sm text-ink-muted">
              还没有添加 PDF 文件。你可以拖入多份课程讲义，或点击右上角「生成 3 页示例 PDF 立即试玩」。
            </div>
          ) : (
            <>
              <ul className="divide-y divide-border rounded-xl border border-border bg-white">
                {mergeFiles.map((item, idx) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-paper-subtle text-xs font-semibold text-ink-secondary">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{item.name}</p>
                        <p className="text-xs text-ink-muted">
                          {item.pageCount} 页 · {formatBytes(item.size)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => moveMergeItem(idx, -1)}
                        disabled={idx === 0}
                        aria-label="上移"
                        className="rounded-lg border border-border p-1.5 text-ink-secondary transition hover:bg-paper-subtle disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveMergeItem(idx, 1)}
                        disabled={idx === mergeFiles.length - 1}
                        aria-label="下移"
                        className="rounded-lg border border-border p-1.5 text-ink-secondary transition hover:bg-paper-subtle disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeMergeItem(item.id)}
                        aria-label="移除"
                        className="rounded-lg border border-border p-1.5 text-ink-muted transition hover:border-pku-border hover:bg-pku-soft hover:text-pku"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-paper-subtle/70 px-4 py-3.5">
                <div className="text-xs text-ink-secondary">
                  共 <strong className="text-ink">{mergeFiles.length}</strong> 份文档 · 合计{' '}
                  <strong className="text-ink">{totalMergePages}</strong> 页 ·{' '}
                  <span>{formatBytes(totalMergeSize)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleMergeDownload()}
                  disabled={mergeFiles.length < 2 || Boolean(busyAction)}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-pku px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-pku-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  合并并下载 merged-pku-openbox.pdf
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 2: SPLIT / EXTRACT */}
      {activeTab === 'split' && (
        <section className="pku-surface rounded-2xl p-6 space-y-5">
          {!splitFile ? (
            <div className="rounded-xl border border-border bg-paper px-5 py-8 text-center text-sm text-ink-muted">
              请先上传一份 PDF（或点击右上角「生成 3 页示例 PDF」），再输入想提取的页码范围。
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-paper px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-ink">{splitFile.name}</p>
                  <p className="text-xs text-ink-muted">
                    总页数：<strong className="text-ink">{splitFile.pageCount} 页</strong> · 大小：
                    {formatBytes(splitFile.size)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSplitFile(null)}
                  className="text-xs font-medium text-ink-muted hover:text-pku"
                >
                  更换文件
                </button>
              </div>

              <div className="space-y-3">
                <label className="block text-sm font-semibold text-ink" htmlFor="split-range-input">
                  输入要保留 / 提取的页码范围
                </label>
                <input
                  id="split-range-input"
                  type="text"
                  value={splitRangeInput}
                  onChange={(e) => setSplitRangeInput(e.target.value)}
                  placeholder="例如：1-3, 5, 7-8"
                  className="w-full rounded-xl border border-border-strong bg-white px-4 py-2.5 font-mono text-sm text-ink focus:border-pku focus:outline-none"
                />

                {/* Quick page preset chips */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-ink-muted">快捷填入：</span>
                  <button
                    type="button"
                    onClick={() => setSplitRangeInput('1')}
                    className="cursor-pointer rounded-full border border-border bg-paper px-3 py-1 text-ink-secondary hover:border-pku hover:text-pku"
                  >
                    仅第 1 页
                  </button>
                  {splitFile.pageCount >= 2 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setSplitRangeInput(
                            Array.from({ length: splitFile.pageCount }, (_, i) => i + 1)
                              .filter((p) => p % 2 === 1)
                              .join(', '),
                          )
                        }
                        className="cursor-pointer rounded-full border border-border bg-paper px-3 py-1 text-ink-secondary hover:border-pku hover:text-pku"
                      >
                        全部奇数页
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSplitRangeInput(
                            Array.from({ length: splitFile.pageCount }, (_, i) => i + 1)
                              .filter((p) => p % 2 === 0)
                              .join(', '),
                          )
                        }
                        className="cursor-pointer rounded-full border border-border bg-paper px-3 py-1 text-ink-secondary hover:border-pku hover:text-pku"
                      >
                        全部偶数页
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSplitRangeInput(`1-${Math.ceil(splitFile.pageCount / 2)}`)
                        }
                        className="cursor-pointer rounded-full border border-border bg-paper px-3 py-1 text-ink-secondary hover:border-pku hover:text-pku"
                      >
                        前半部分
                      </button>
                    </>
                  )}
                </div>

                {/* Live parsed validation preview */}
                {splitValidation && (
                  <div
                    className={`rounded-xl border px-4 py-3 text-xs ${
                      splitValidation.ok
                        ? 'border-tier-a-border bg-tier-a-soft/80 text-tier-a'
                        : 'border-pku-border bg-pku-soft text-pku'
                    }`}
                  >
                    {splitValidation.ok ? (
                      <div className="space-y-2">
                        <p className="font-semibold">
                          ✓ 实时解析有效：将按顺序提取 {splitValidation.pages.length} 页（
                          {splitValidation.normalized}）
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {splitValidation.pages.slice(0, 24).map((p) => (
                            <span
                              key={p}
                              className="rounded-md border border-tier-a-border bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-tier-a"
                            >
                              第 {p} 页
                            </span>
                          ))}
                          {splitValidation.pages.length > 24 && (
                            <span className="px-1 py-0.5 text-[11px] text-tier-a">
                              ... 等共 {splitValidation.pages.length} 页
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="font-medium">{splitValidation.error}</p>
                    )}
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleSplitDownload()}
                  disabled={!splitValidation?.ok || Boolean(busyAction)}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-pku px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-pku-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Scissors className="h-4 w-4" />
                  提取所选页面并下载 PDF
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 3: ROTATE */}
      {activeTab === 'rotate' && (
        <section className="pku-surface rounded-2xl p-6 space-y-5">
          {!rotateFile ? (
            <div className="rounded-xl border border-border bg-paper px-5 py-8 text-center text-sm text-ink-muted">
              请先上传一份需要修正方向的 PDF（如横拍扫描件或倒置课件）。
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-paper px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-ink">{rotateFile.name}</p>
                  <p className="text-xs text-ink-muted">
                    共 <strong className="text-ink">{rotateFile.pageCount} 页</strong> ·{' '}
                    {formatBytes(rotateFile.size)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRotateFile(null)}
                  className="text-xs font-medium text-ink-muted hover:text-pku"
                >
                  更换文件
                </button>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2.5">
                  <p className="text-sm font-semibold text-ink">1. 选择顺时针旋转角度</p>
                  <div className="grid grid-cols-3 gap-2">
                    {([90, 180, 270] as const).map((angle) => (
                      <button
                        key={angle}
                        type="button"
                        onClick={() => setRotateAngle(angle)}
                        className={`cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm font-semibold transition ${
                          rotateAngle === angle
                            ? 'border-pku bg-pku-soft text-pku'
                            : 'border-border bg-white text-ink-secondary hover:border-border-strong'
                        }`}
                      >
                        {angle}°
                        <span className="mt-0.5 block text-[11px] font-normal text-ink-muted">
                          {angle === 90 ? '右转 90°' : angle === 180 ? '上下倒转' : '左转 90°'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <p className="text-sm font-semibold text-ink">2. 选择应用范围</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setRotateScope('all')}
                      className={`flex-1 cursor-pointer rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                        rotateScope === 'all'
                          ? 'border-pku bg-pku-soft text-pku'
                          : 'border-border bg-white text-ink-secondary hover:border-border-strong'
                      }`}
                    >
                      全部页面（1-{rotateFile.pageCount}）
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotateScope('range')}
                      className={`flex-1 cursor-pointer rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                        rotateScope === 'range'
                          ? 'border-pku bg-pku-soft text-pku'
                          : 'border-border bg-white text-ink-secondary hover:border-border-strong'
                      }`}
                    >
                      仅指定页码
                    </button>
                  </div>

                  {rotateScope === 'range' && (
                    <div className="space-y-1.5 pt-1">
                      <input
                        type="text"
                        value={rotateRangeInput}
                        onChange={(e) => setRotateRangeInput(e.target.value)}
                        placeholder={`例如：1, 3 或 2-${rotateFile.pageCount}`}
                        className="w-full rounded-xl border border-border-strong bg-white px-3.5 py-2 font-mono text-sm text-ink focus:border-pku focus:outline-none"
                      />
                      {rotateValidation && (
                        <p
                          className={`text-xs ${
                            rotateValidation.ok ? 'text-tier-a' : 'text-pku'
                          }`}
                        >
                          {rotateValidation.ok
                            ? `将旋转第 ${rotateValidation.normalized} 页（共 ${rotateValidation.pages.length} 页）`
                            : rotateValidation.error}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleRotateDownload()}
                  disabled={
                    (rotateScope === 'range' && !rotateValidation?.ok) ||
                    Boolean(busyAction)
                  }
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-pku px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-pku-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RotateCw className="h-4 w-4" />
                  旋转并下载 PDF
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 4: PDF TO PNG */}
      {activeTab === 'to-png' && (
        <section className="pku-surface rounded-2xl p-6 space-y-5">
          {!pngFile ? (
            <div className="rounded-xl border border-border bg-paper px-5 py-8 text-center text-sm text-ink-muted">
              上传任意 PDF 后，将通过 pdfjs-dist 在本地渲染逐页实时画布预览，支持单页存图或一键打包 .zip。
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-paper px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-ink">{pngFile.name}</p>
                  <p className="text-xs text-ink-muted">
                    共 <strong className="text-ink">{pngFile.pageCount} 页</strong> ·{' '}
                    {formatBytes(pngFile.size)}
                    {renderProgress.running &&
                      ` · 正在渲染 ${renderProgress.done}/${renderProgress.total} 页...`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-border bg-white p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setPngScale(1.5)}
                      className={`cursor-pointer rounded-md px-3 py-1.5 font-medium transition ${
                        pngScale === 1.5
                          ? 'bg-pku text-white'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      1.5x 标准
                    </button>
                    <button
                      type="button"
                      onClick={() => setPngScale(2)}
                      className={`cursor-pointer rounded-md px-3 py-1.5 font-medium transition ${
                        pngScale === 2
                          ? 'bg-pku text-white'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      2x 高清
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDownloadAllZip()}
                    disabled={
                      renderedPages.length === 0 ||
                      renderProgress.running ||
                      Boolean(busyAction)
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-pku px-4 py-2 text-xs font-semibold text-white transition hover:bg-pku-hover disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <FileArchive className="h-3.5 w-3.5" />
                    打包全部 {renderedPages.length} 页为 .zip
                  </button>
                </div>
              </div>

              {/* >30 page cap warning */}
              {pngFile.pageCount > MAX_SAFE_RENDER_PAGES && !pngIncludeAllPages && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-tier-c-border bg-tier-c-soft px-4 py-3 text-xs text-tier-c">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      该 PDF 共 {pngFile.pageCount} 页，为避免手机或轻薄本内存占用过高，默认先渲染前{' '}
                      {MAX_SAFE_RENDER_PAGES} 页。
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPngIncludeAllPages(true)}
                    className="cursor-pointer rounded-lg border border-tier-c/40 bg-white px-3 py-1 font-semibold text-tier-c hover:bg-tier-c hover:text-white"
                  >
                    继续渲染全部 {pngFile.pageCount} 页
                  </button>
                </div>
              )}

              {/* Live canvas preview grid */}
              {renderedPages.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {renderedPages.map((page) => (
                    <div
                      key={`${pngFile.id}-${pngScale}-${page.pageNumber}`}
                      className="flex flex-col rounded-xl border border-border bg-paper/60 p-3"
                    >
                      <PageCanvasThumbnail
                        sourceCanvas={page.previewCanvas}
                        pageNumber={page.pageNumber}
                      />
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="text-xs text-ink-secondary">
                          <span className="font-semibold text-ink">第 {page.pageNumber} 页</span>
                          <span className="ml-1.5 font-mono text-[11px] text-ink-muted">
                            {page.width}×{page.height}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadSinglePng(page)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1 text-xs font-medium text-ink-secondary transition hover:border-pku hover:text-pku"
                        >
                          <Download className="h-3.5 w-3.5" />
                          保存 PNG
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Subtle Open-Source Attribution & BentoPDF Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-paper-subtle/70 px-5 py-3.5 text-xs text-ink-secondary">
        <span>
          本地引擎致敬开源项目{' '}
          <a
            href="https://github.com/alam00000/bentopdf"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-ink underline decoration-border-strong underline-offset-2 hover:text-pku"
          >
            alam00000/bentopdf
          </a>{' '}
          · 基于 pdf-lib、pdfjs-dist 与 JSZip 纯静态运行。
        </span>
        <a
          href="https://www.bentopdf.com"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-pku hover:underline"
        >
          需要签名/裁剪等 40+ 冷门 PDF 功能？前往 BentoPDF 开源官网
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </footer>
    </div>
  );
}
