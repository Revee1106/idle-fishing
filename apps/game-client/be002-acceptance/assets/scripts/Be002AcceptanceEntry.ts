/**
 * BE-002 FINAL-02 Isolated Cross-Runtime Acceptance Entry (Cocos Creator 3.8.8).
 *
 * Strictly isolated from formal game UI and FE-000/FE-001/FE-002 scenes:
 * - Consumes ONLY the formal backend Cocos ESM artifacts synced from packages/game-core/dist/cocos/.
 * - Zero duplicate RNG, math, time, weather, or environment algorithms.
 * - Zero BigInt polyfill or Number downgrade.
 * - Handles platform IO (file write/download/share/chunk dump), monotonic timer selection,
 *   runtime metadata collection, and explicit stage/error reporting.
 */
import {
  _decorator,
  Button,
  Color,
  Component,
  HorizontalTextAlignment,
  Label,
  Layers,
  Layout,
  Mask,
  Node,
  Overflow,
  resources,
  ScrollView,
  Size,
  Sprite,
  SpriteFrame,
  UITransform,
  VerticalTextAlignment,
  Widget,
} from 'cc';
import {
  performanceInput,
  runEnvironmentPerformance,
  runTargetAcceptance,
  targetInputs,
} from './be002/acceptance/index.mjs';
import { BE002_BUILD_META } from './be002-build-meta';

const { ccclass } = _decorator;

type AcceptanceHostKind = 'WEB' | 'WECHAT_DEVTOOLS' | 'WECHAT_ANDROID' | 'WECHAT_IOS' | 'WECHAT_OTHER' | 'UNKNOWN';
type RunStatus =
  | 'BOOTING'
  | 'READY'
  | 'RUNNING_CORRECTNESS'
  | 'CORRECTNESS_DONE'
  | 'RUNNING_PERFORMANCE'
  | 'PERFORMANCE_DONE'
  | 'ERROR';

interface StageErrorRecord {
  readonly stage: string;
  readonly timestampUtc: string;
  readonly name: string;
  readonly message: string;
  readonly stack: string | null;
  readonly runtimeLabel: string;
}

interface TimerProbeResult {
  readonly available: boolean;
  readonly timerLabel: string;
  readonly apiName: string;
  readonly unit: 'ms' | 'us_to_ms' | 'unavailable';
  readonly divider: number;
  readonly calibrationWallMs: number | null;
  readonly calibrationRawDelta: number | null;
  readonly calibrationRatio: number | null;
  readonly rawSample: number | null;
  readonly nowMs: (() => number) | null;
}

interface RuntimeMetadataReport {
  readonly schema: 'be002-final-runtime-metadata-v1';
  readonly final01CandidateSha: string;
  readonly frozenCoreSha: string;
  readonly buildId: string;
  readonly buildTimeUtc: string;
  readonly buildTarget: string;
  readonly artifactManifestSha256: string;
  readonly cocosCreatorVersion: string;
  readonly hostKind: AcceptanceHostKind;
  readonly runtimeLabel: string;
  readonly jsEngineVersion: string;
  readonly startedAtUtc: string;
  readonly capabilities: {
    readonly hasBigInt: boolean;
    readonly hasDataView: boolean;
    readonly hasDataViewBigUint64: boolean;
    readonly hasTextEncoder: boolean;
    readonly hasWxGlobal: boolean;
    readonly hasWxFileSystemManager: boolean;
    readonly hasWxShareFileMessage: boolean;
  };
  readonly timer: {
    readonly available: boolean;
    readonly timerLabel: string;
    readonly apiName: string;
    readonly unit: string;
    readonly divider: number;
    readonly calibrationWallMs: number | null;
    readonly calibrationRawDelta: number | null;
    readonly calibrationRatio: number | null;
    readonly rawSample: number | null;
  };
  readonly platformDetails: Record<string, unknown>;
}

interface WxMiniGameApi {
  env?: { USER_DATA_PATH?: string };
  getFileSystemManager?: () => {
    accessSync(path: string): void;
    mkdirSync(dirPath: string, recursive?: boolean): void;
    writeFileSync(filePath: string, data: string, encoding?: string): void;
    readFileSync(filePath: string, encoding?: string): string | ArrayBuffer;
  };
  getPerformance?: () => { now?: () => number };
  getSystemInfoSync?: () => Record<string, unknown>;
  getDeviceInfo?: () => Record<string, unknown>;
  getAppBaseInfo?: () => Record<string, unknown>;
  shareFileMessage?: (opts: {
    filePath: string;
    fileName?: string;
    success?: () => void;
    fail?: (err: unknown) => void;
  }) => void;
  setClipboardData?: (opts: {
    data: string;
    success?: () => void;
    fail?: (err: unknown) => void;
  }) => void;
  getClipboardData?: (opts: {
    success?: (res: { data: string }) => void;
    fail?: (err: unknown) => void;
  }) => void;
  request?: (opts: {
    url: string;
    method?: 'GET' | 'POST';
    header?: Record<string, string>;
    data?: string;
    dataType?: string;
    timeout?: number;
    success?: (res: { statusCode: number; data: unknown }) => void;
    fail?: (err: unknown) => void;
  }) => void;
  showToast?: (opts: { title: string; icon?: string; duration?: number }) => void;
}

interface Be002GlobalHarness {
  readonly ready: boolean;
  readonly buildMeta: typeof BE002_BUILD_META;
  getStatus: () => Record<string, unknown>;
  getRuntimeMetadata: () => RuntimeMetadataReport | null;
  getTargetRawJson: () => string | null;
  getPerformanceJson: () => string | null;
  getErrorLogJson: () => string;
  runCorrectness: () => Promise<{ ok: boolean; bytes?: number; elapsedMs?: number; error?: StageErrorRecord }>;
  runPerformance: () => Promise<{ ok: boolean; bytes?: number; elapsedMs?: number; error?: StageErrorRecord }>;
  exportTargetRaw: () => Promise<{ ok: boolean; detail: string }>;
  exportPerformance: () => Promise<{ ok: boolean; detail: string }>;
  exportMetadataAndErrors: () => Promise<{ ok: boolean; detail: string }>;
  dumpChunksToConsole: (which: 'raw' | 'perf' | 'meta' | 'errors') => { ok: boolean; chunks: number };
}

const PALETTE = {
  bg: new Color(15, 23, 42, 255),
  card: new Color(30, 41, 59, 255),
  cardAlt: new Color(51, 65, 85, 255),
  primary: new Color(14, 116, 144, 255),
  secondary: new Color(30, 64, 175, 255),
  accent: new Color(56, 189, 248, 255),
  success: new Color(16, 185, 129, 255),
  warn: new Color(245, 158, 11, 255),
  danger: new Color(220, 38, 38, 255),
  text: new Color(241, 245, 249, 255),
  muted: new Color(148, 163, 184, 255),
};

function getWx(): WxMiniGameApi | null {
  const g = globalThis as { wx?: WxMiniGameApi };
  return typeof g.wx === 'object' && g.wx !== null ? g.wx : null;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 24);
  });
}

function safeCall<T>(fn: (() => T) | undefined): T | null {
  if (typeof fn !== 'function') return null;
  try {
    return fn();
  } catch {
    return null;
  }
}

function utf8ByteLength(str: string): number {
  if (typeof TextEncoder === 'function') {
    try {
      return new TextEncoder().encode(str).byteLength;
    } catch {
      // fall through
    }
  }
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

function fnv1aHex(str: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function createUiNode(name: string, w: number, h: number): Node {
  const node = new Node(name);
  node.layer = Layers.Enum.UI_2D;
  const tf = node.addComponent(UITransform);
  tf.setContentSize(new Size(w, h));
  return node;
}

function createPanel(name: string, w: number, h: number, color: Color, whiteFrame: SpriteFrame): Node {
  const node = createUiNode(name, w, h);
  const sp = node.addComponent(Sprite);
  sp.type = Sprite.Type.SIMPLE;
  sp.sizeMode = Sprite.SizeMode.CUSTOM;
  sp.spriteFrame = whiteFrame;
  sp.color = color.clone();
  return node;
}

function createLabel(
  name: string,
  text: string,
  w: number,
  h: number,
  fontSize: number,
  color: Color,
  align: HorizontalTextAlignment = HorizontalTextAlignment.LEFT,
  vAlign: VerticalTextAlignment = VerticalTextAlignment.CENTER,
  overflow: Overflow = Overflow.SHRINK,
  isBold = false
): { node: Node; label: Label } {
  const node = createUiNode(name, w, h);
  const label = node.addComponent(Label);
  label.string = text;
  label.fontSize = fontSize;
  label.lineHeight = Math.round(fontSize * 1.32);
  label.color = color.clone();
  label.horizontalAlign = align;
  label.verticalAlign = vAlign;
  label.overflow = overflow;
  label.isBold = isBold;
  return { node, label };
}

function createButton(
  name: string,
  text: string,
  w: number,
  h: number,
  bgColor: Color,
  whiteFrame: SpriteFrame,
  onClick: () => void,
  fontSize = 20
): { node: Node; label: Label; trigger: () => void } {
  const node = createPanel(name, w, h, bgColor, whiteFrame);
  const btn = node.addComponent(Button);
  btn.transition = Button.Transition.SCALE;
  btn.zoomScale = 0.97;
  btn.target = node;
  const { node: lblNode, label } = createLabel(
    `${name}_Label`,
    text,
    w - 16,
    h - 8,
    fontSize,
    Color.WHITE,
    HorizontalTextAlignment.CENTER,
    VerticalTextAlignment.CENTER,
    Overflow.SHRINK,
    true
  );
  node.addChild(lblNode);
  node.on(Button.EventType.CLICK, onClick);
  return { node, label, trigger: onClick };
}

async function probeMonotonicTimer(): Promise<TimerProbeResult> {
  const wx = getWx();
  if (wx && typeof wx.getPerformance === 'function') {
    try {
      const perf = wx.getPerformance();
      if (perf && typeof perf.now === 'function') {
        const p0 = perf.now();
        const t0 = Date.now();
        await new Promise<void>((resolve) => setTimeout(resolve, 60));
        const p1 = perf.now();
        const t1 = Date.now();
        const dWall = t1 - t0;
        const dRaw = p1 - p0;
        const ratio = dWall > 0 ? dRaw / dWall : null;
        const isMicro = (ratio !== null && ratio > 200) || (ratio === null && p0 > 1e12);
        const divider = isMicro ? 1000 : 1;
        const unit = isMicro ? 'us_to_ms' : 'ms';
        return {
          available: true,
          timerLabel: isMicro
            ? `wx.getPerformance().now() / 1000 (calibrated us->ms, ratio=${ratio !== null ? ratio.toFixed(2) : 'heuristic'})`
            : `wx.getPerformance().now() (calibrated ms, ratio=${ratio !== null ? ratio.toFixed(2) : 'heuristic'})`,
          apiName: 'wx.getPerformance().now',
          unit,
          divider,
          calibrationWallMs: dWall,
          calibrationRawDelta: dRaw,
          calibrationRatio: ratio !== null ? Number(ratio.toFixed(3)) : null,
          rawSample: p0,
          nowMs: () => perf.now!() / divider,
        };
      }
    } catch {
      // Fall through to global performance.now probe
    }
  }

  const gPerf = (globalThis as { performance?: { now?: () => number } }).performance;
  if (gPerf && typeof gPerf.now === 'function') {
    const p0 = gPerf.now();
    const t0 = Date.now();
    await new Promise<void>((resolve) => setTimeout(resolve, 50));
    const p1 = gPerf.now();
    const t1 = Date.now();
    const dWall = t1 - t0;
    const dRaw = p1 - p0;
    const ratio = dWall > 0 ? dRaw / dWall : null;
    return {
      available: true,
      timerLabel: 'performance.now (DOMHighResTimeStamp ms)',
      apiName: 'globalThis.performance.now',
      unit: 'ms',
      divider: 1,
      calibrationWallMs: dWall,
      calibrationRawDelta: Number(dRaw.toFixed(4)),
      calibrationRatio: ratio !== null ? Number(ratio.toFixed(3)) : null,
      rawSample: Number(p0.toFixed(4)),
      nowMs: () => gPerf.now!(),
    };
  }

  return {
    available: false,
    timerLabel: 'UNAVAILABLE (no monotonic timer API)',
    apiName: 'NONE',
    unit: 'unavailable',
    divider: 1,
    calibrationWallMs: null,
    calibrationRawDelta: null,
    calibrationRatio: null,
    rawSample: null,
    nowMs: null,
  };
}

function collectPlatformInfo(): {
  hostKind: AcceptanceHostKind;
  runtimeLabel: string;
  jsEngineVersion: string;
  platformDetails: Record<string, unknown>;
} {
  const wx = getWx();
  if (wx) {
    const sys = safeCall(() => wx.getSystemInfoSync?.()) ?? {};
    const dev = safeCall(() => wx.getDeviceInfo?.()) ?? {};
    const app = safeCall(() => wx.getAppBaseInfo?.()) ?? {};
    const platform = String(dev.platform ?? sys.platform ?? 'unknown').toLowerCase();
    const brand = String(dev.brand ?? sys.brand ?? 'unknown');
    const model = String(dev.model ?? sys.model ?? 'unknown');
    const system = String(dev.system ?? sys.system ?? 'unknown');
    const wxVersion = String(app.version ?? sys.version ?? 'unknown');
    const sdkVersion = String(app.SDKVersion ?? sys.SDKVersion ?? 'unknown');
    const abi = dev.abi ?? sys.abi ?? 'unknown';
    const cpuType = dev.cpuType ?? sys.cpuType ?? 'unknown';
    const benchmarkLevel = dev.benchmarkLevel ?? sys.benchmarkLevel ?? null;
    const hostInfo = app.host ?? sys.host ?? null;

    let hostKind: AcceptanceHostKind = 'WECHAT_OTHER';
    if (platform === 'devtools') hostKind = 'WECHAT_DEVTOOLS';
    else if (platform === 'android' || /harmony/i.test(system)) hostKind = 'WECHAT_ANDROID';
    else if (platform === 'ios') hostKind = 'WECHAT_IOS';

    const runtimeLabel =
      hostKind === 'WECHAT_DEVTOOLS'
        ? `Cocos ${BE002_BUILD_META.cocosCreatorVersion} wechatgame / WeChat DevTools (${platform}) / ${system} / WeChat ${wxVersion} / SDK ${sdkVersion}`
        : `Cocos ${BE002_BUILD_META.cocosCreatorVersion} wechatgame / ${hostKind} / ${brand} ${model} / ${system} / WeChat ${wxVersion} / SDK ${sdkVersion}`;

    return {
      hostKind,
      runtimeLabel,
      jsEngineVersion: 'unknown',
      platformDetails: {
        platform,
        brand,
        model,
        system,
        wxVersion,
        sdkVersion,
        abi,
        cpuType,
        benchmarkLevel,
        host: hostInfo,
        userDataPathPresent: Boolean(wx.env?.USER_DATA_PATH),
      },
    };
  }

  if (typeof window !== 'undefined' && typeof navigator !== 'undefined') {
    const ua = String(navigator.userAgent ?? 'unknown');
    const navPlatform = String(navigator.platform ?? 'unknown');
    const cores = (navigator as { hardwareConcurrency?: number }).hardwareConcurrency ?? null;
    const deviceMemory = (navigator as { deviceMemory?: number }).deviceMemory ?? null;
    const uaData = (navigator as { userAgentData?: { brands?: unknown[]; platform?: string; mobile?: boolean } })
      .userAgentData;
    const runtimeLabel = `Cocos ${BE002_BUILD_META.cocosCreatorVersion} web-mobile / ${navPlatform} / ${ua}`;
    return {
      hostKind: 'WEB',
      runtimeLabel,
      jsEngineVersion: 'unknown',
      platformDetails: {
        userAgent: ua,
        platform: navPlatform,
        hardwareConcurrency: cores,
        deviceMemory,
        userAgentDataBrands: uaData?.brands ?? null,
        userAgentDataPlatform: uaData?.platform ?? null,
        href: typeof location !== 'undefined' ? location.href : null,
      },
    };
  }

  return {
    hostKind: 'UNKNOWN',
    runtimeLabel: `Cocos ${BE002_BUILD_META.cocosCreatorVersion} unknown-runtime`,
    jsEngineVersion: 'unknown',
    platformDetails: {},
  };
}

@ccclass('Be002AcceptanceEntry')
export class Be002AcceptanceEntry extends Component {
  private status: RunStatus = 'BOOTING';
  private metadata: RuntimeMetadataReport | null = null;
  private timerProbe: TimerProbeResult | null = null;
  private targetRawJson: string | null = null;
  private performanceJson: string | null = null;
  private errors: StageErrorRecord[] = [];
  private logLines: string[] = [];

  private statusLabel: Label | null = null;
  private metaLabel: Label | null = null;
  private summaryLabel: Label | null = null;
  private logLabel: Label | null = null;
  private logScroll: ScrollView | null = null;
  private busy = false;

  start(): void {
    void this.bootstrap();
  }

  private loadWhiteFrame(): Promise<SpriteFrame> {
    return new Promise((resolve, reject) => {
      resources.load('textures/white_pixel/spriteFrame', SpriteFrame, (err, asset) => {
        if (err || !asset) reject(err ?? new Error('Missing textures/white_pixel/spriteFrame'));
        else resolve(asset);
      });
    });
  }

  private appendLog(line: string): void {
    const ts = new Date().toISOString().slice(11, 23);
    this.logLines.push(`[${ts}] ${line}`);
    if (this.logLines.length > 80) {
      this.logLines = this.logLines.slice(this.logLines.length - 80);
    }
    if (this.logLabel) {
      this.logLabel.string = this.logLines.join('\n');
    }
    if (this.logScroll) {
      this.logScroll.scrollToBottom(0.05);
    }
    console.log(`[BE002-ACCEPTANCE] ${line}`);
  }

  private recordError(stage: string, err: unknown): StageErrorRecord {
    const e = err instanceof Error ? err : new Error(String(err));
    const rec: StageErrorRecord = {
      stage,
      timestampUtc: new Date().toISOString(),
      name: e.name || 'Error',
      message: e.message || String(err),
      stack: typeof e.stack === 'string' ? e.stack : null,
      runtimeLabel: this.metadata?.runtimeLabel ?? 'uninitialized',
    };
    this.errors.push(rec);
    this.setStatus('ERROR');
    this.appendLog(`ERROR [${stage}]: ${rec.name}: ${rec.message}`);
    this.tryWriteWxFile('error-log.json', JSON.stringify(this.errors, null, 2));
    return rec;
  }

  private setStatus(next: RunStatus): void {
    this.status = next;
    if (this.statusLabel) {
      this.statusLabel.string = `STATUS: ${next}${this.errors.length > 0 ? ` (errors=${this.errors.length})` : ''}`;
      if (next === 'ERROR') this.statusLabel.color = PALETTE.danger.clone();
      else if (next === 'CORRECTNESS_DONE' || next === 'PERFORMANCE_DONE') {
        this.statusLabel.color = PALETTE.success.clone();
      } else if (next === 'RUNNING_CORRECTNESS' || next === 'RUNNING_PERFORMANCE') {
        this.statusLabel.color = PALETTE.warn.clone();
      } else {
        this.statusLabel.color = PALETTE.accent.clone();
      }
    }
  }

  private refreshSummary(): void {
    if (!this.summaryLabel) return;
    const rawInfo = this.targetRawJson
      ? `target-raw.json: READY (${utf8ByteLength(this.targetRawJson)} B)`
      : 'target-raw.json: NOT_RUN';
    const perfInfo = this.performanceJson
      ? `environment-performance.json: READY (${utf8ByteLength(this.performanceJson)} B)`
      : 'environment-performance.json: NOT_RUN';
    const errInfo =
      this.errors.length > 0
        ? `Last Error: [${this.errors[this.errors.length - 1].stage}] ${this.errors[this.errors.length - 1].message}`
        : 'Errors: 0';
    this.summaryLabel.string = `${rawInfo}\n${perfInfo}\n${errInfo}`;
  }

  private tryWriteWxFile(fileName: string, content: string): { ok: boolean; path?: string; detail: string } {
    const wx = getWx();
    if (!wx) return { ok: false, detail: 'Not a WeChat runtime' };
    if (typeof wx.getFileSystemManager !== 'function' || !wx.env?.USER_DATA_PATH) {
      return { ok: false, detail: 'wx.getFileSystemManager or USER_DATA_PATH unavailable' };
    }
    try {
      const fsm = wx.getFileSystemManager();
      const dir = `${wx.env.USER_DATA_PATH}/be002_acceptance`;
      try {
        fsm.accessSync(dir);
      } catch {
        fsm.mkdirSync(dir, true);
      }
      const fullPath = `${dir}/${fileName}`;
      fsm.writeFileSync(fullPath, content, 'utf8');
      const readback = fsm.readFileSync(fullPath, 'utf8');
      if (typeof readback !== 'string' || readback.length !== content.length) {
        return {
          ok: false,
          path: fullPath,
          detail: `Readback length mismatch (expected ${content.length}, got ${typeof readback === 'string' ? readback.length : 'non-string'})`,
        };
      }
      return {
        ok: true,
        path: fullPath,
        detail: `Saved & verified ${fullPath} (${utf8ByteLength(content)} UTF-8 bytes)`,
      };
    } catch (err) {
      return { ok: false, detail: `WeChat FS write failed: ${String((err as { errMsg?: string })?.errMsg ?? err)}` };
    }
  }

  private triggerWebDownload(fileName: string, content: string): { ok: boolean; detail: string } {
    if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
      return { ok: false, detail: 'Web Blob/URL download API unavailable' };
    }
    try {
      const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        try {
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        } catch {
          // ignore cleanup error
        }
      }, 250);
      return { ok: true, detail: `Triggered Web download: ${fileName} (${utf8ByteLength(content)} B)` };
    } catch (err) {
      return { ok: false, detail: `Web download failed: ${err instanceof Error ? err.message : String(err)}` };
    }
  }

  private async tryWxClipboardCopy(label: string, content: string): Promise<{ ok: boolean; detail: string }> {
    const wx = getWx();
    if (!wx || typeof wx.setClipboardData !== 'function') {
      return { ok: false, detail: 'wx.setClipboardData unavailable' };
    }
    const expectedFnv = fnv1aHex(content);
    const setRes = await new Promise<{ ok: boolean; err?: string }>((resolve) => {
      wx.setClipboardData!({
        data: content,
        success: () => resolve({ ok: true }),
        fail: (err) => resolve({ ok: false, err: String((err as { errMsg?: string })?.errMsg ?? err) }),
      });
    });
    if (!setRes.ok) {
      return { ok: false, detail: `Clipboard copy failed for ${label}: ${setRes.err}` };
    }
    if (typeof wx.getClipboardData === 'function') {
      const verify = await new Promise<{ ok: boolean; detail: string }>((resolve) => {
        wx.getClipboardData!({
          success: (res) => {
            const got = typeof res?.data === 'string' ? res.data : '';
            const gotFnv = fnv1aHex(got);
            if (got.length === content.length && gotFnv === expectedFnv) {
              resolve({
                ok: true,
                detail: `Copied & verified ${label} to clipboard (${utf8ByteLength(content)} B, fnv1a=${expectedFnv})`,
              });
            } else {
              resolve({
                ok: false,
                detail: `Clipboard readback mismatch for ${label}: expected ${content.length}/${expectedFnv}, got ${got.length}/${gotFnv}`,
              });
            }
          },
          fail: (err) =>
            resolve({
              ok: true,
              detail: `Copied ${label} to clipboard (${utf8ByteLength(content)} B, fnv1a=${expectedFnv}; readback skipped: ${String((err as { errMsg?: string })?.errMsg ?? err)})`,
            }),
        });
      });
      return verify;
    }
    return {
      ok: true,
      detail: `Copied ${label} to clipboard (${utf8ByteLength(content)} B, fnv1a=${expectedFnv})`,
    };
  }

  private compactJsonLossless(prettyJson: string): string {
    try {
      return JSON.stringify(JSON.parse(prettyJson));
    } catch {
      return prettyJson;
    }
  }

  private async exportJsonFile(fileName: string, content: string | null): Promise<{ ok: boolean; detail: string }> {
    if (!content) {
      const msg = `Cannot export ${fileName}: data not generated yet`;
      this.appendLog(msg);
      return { ok: false, detail: msg };
    }
    const wx = getWx();
    if (wx) {
      const writeRes = this.tryWriteWxFile(fileName, content);
      this.appendLog(writeRes.detail);
      if (!writeRes.ok || !writeRes.path) {
        return { ok: false, detail: writeRes.detail };
      }
      if (typeof wx.shareFileMessage === 'function' && this.metadata?.hostKind !== 'WECHAT_DEVTOOLS') {
        return await new Promise((resolve) => {
          wx.shareFileMessage!({
            filePath: writeRes.path!,
            fileName,
            success: () => {
              const okMsg = `Shared ${fileName} via wx.shareFileMessage (${writeRes.path})`;
              this.appendLog(okMsg);
              resolve({ ok: true, detail: okMsg });
            },
            fail: (err) => {
              const failMsg = `File saved at ${writeRes.path}; shareFileMessage declined/failed: ${String((err as { errMsg?: string })?.errMsg ?? err)}`;
              this.appendLog(failMsg);
              resolve({ ok: true, detail: failMsg });
            },
          });
        });
      }
      if (this.metadata?.hostKind !== 'WECHAT_DEVTOOLS') {
        const compact = this.compactJsonLossless(content);
        const clipRes = await this.tryWxClipboardCopy(fileName, compact);
        this.appendLog(clipRes.detail);
        if (typeof wx.showToast === 'function') {
          wx.showToast({
            title: clipRes.ok ? `Copied ${fileName}` : `Saved ${fileName}`,
            icon: 'none',
            duration: 2200,
          });
        }
        return { ok: true, detail: `${writeRes.detail} | ${clipRes.detail}` };
      }
      if (typeof wx.showToast === 'function') {
        wx.showToast({ title: `Saved ${fileName}`, icon: 'none', duration: 2000 });
      }
      return { ok: true, detail: writeRes.detail };
    }

    const dlRes = this.triggerWebDownload(fileName, content);
    this.appendLog(dlRes.detail);
    return dlRes;
  }

  private async tryWxLocalCollectorUpload(fileName: string, content: string): Promise<{ ok: boolean; detail: string }> {
    const collectorUrl = (BE002_BUILD_META as { localCollectorUrl?: string | null }).localCollectorUrl;
    if (!collectorUrl) {
      return { ok: false, detail: 'No local collector URL configured' };
    }
    const wx = getWx();
    if (!wx || typeof wx.request !== 'function') {
      return { ok: false, detail: 'wx.request unavailable' };
    }
    const fnv = fnv1aHex(content);
    const endpoint = `${collectorUrl.replace(/\/+$/, '')}/upload?file=${encodeURIComponent(fileName)}`;
    return await new Promise((resolve) => {
      wx.request!({
        url: endpoint,
        method: 'POST',
        header: {
          'content-type': 'application/json; charset=utf-8',
          'x-be002-fnv1a': fnv,
        },
        data: content,
        dataType: 'json',
        timeout: 15000,
        success: (res) => {
          const body = (res.data ?? {}) as { ok?: boolean; bytes?: number; fnv1a?: string; error?: string };
          if (res.statusCode === 200 && body.ok) {
            resolve({
              ok: true,
              detail: `Uploaded ${fileName} -> PC OK (${body.bytes ?? utf8ByteLength(content)} B, fnv1a=${body.fnv1a ?? fnv})`,
            });
          } else {
            resolve({
              ok: false,
              detail: `Upload ${fileName} HTTP ${res.statusCode}: ${body.error ?? JSON.stringify(res.data)}`,
            });
          }
        },
        fail: (err) => {
          resolve({
            ok: false,
            detail: `Upload ${fileName} failed: ${String((err as { errMsg?: string })?.errMsg ?? err)}`,
          });
        },
      });
    });
  }

  private async exportAllBundleOrMetadata(): Promise<{ ok: boolean; detail: string }> {
    const metaText = this.metadata ? JSON.stringify(this.metadata, null, 2) + '\n' : null;
    const wx = getWx();
    const collectorUrl = (BE002_BUILD_META as { localCollectorUrl?: string | null }).localCollectorUrl;
    if (wx && collectorUrl && this.metadata?.hostKind !== 'WECHAT_DEVTOOLS') {
      const filesToSend: Array<{ name: string; text: string | null }> = [
        { name: 'runtime-metadata.json', text: metaText },
        { name: 'target-raw.json', text: this.targetRawJson },
        { name: 'environment-performance.json', text: this.performanceJson },
        { name: 'error-log.json', text: JSON.stringify(this.errors, null, 2) + '\n' },
      ];
      let sent = 0;
      let failed = 0;
      for (let i = 0; i < filesToSend.length; i++) {
        const item = filesToSend[i];
        if (!item.text) continue;
        this.tryWriteWxFile(item.name, item.text);
        const up = await this.tryWxLocalCollectorUpload(item.name, item.text);
        this.appendLog(up.detail);
        if (up.ok) sent += 1;
        else failed += 1;
      }
      if (typeof wx.showToast === 'function') {
        wx.showToast({
          title: failed === 0 ? `Uploaded ${sent} files!` : `Upload err (${sent} ok, ${failed} fail)`,
          icon: 'none',
          duration: 2500,
        });
      }
      if (sent > 0 && failed === 0) {
        return { ok: true, detail: `Uploaded ${sent} verified UTF-8 JSON file(s) to PC collector` };
      }
    }
    if (wx && this.metadata?.hostKind !== 'WECHAT_DEVTOOLS' && this.targetRawJson && this.performanceJson) {
      if (metaText) this.tryWriteWxFile('runtime-metadata.json', metaText);
      if (this.errors.length > 0) this.tryWriteWxFile('error-log.json', JSON.stringify(this.errors, null, 2) + '\n');
      const bundle = JSON.stringify({
        meta: this.metadata,
        raw: JSON.parse(this.targetRawJson),
        perf: JSON.parse(this.performanceJson),
        errors: this.errors,
      });
      const clipRes = await this.tryWxClipboardCopy('ALL-IN-ONE bundle', bundle);
      this.appendLog(clipRes.detail);
      if (clipRes.ok) {
        if (typeof wx.showToast === 'function') {
          wx.showToast({ title: 'Copied ALL JSON bundle', icon: 'none', duration: 2500 });
        }
        return clipRes;
      }
      this.appendLog('Bundle too large for single clipboard; use Buttons 2, 4, and 5 separately.');
    }
    const metaRes = await this.exportJsonFile('runtime-metadata.json', metaText);
    if (this.errors.length > 0) {
      await this.exportJsonFile('error-log.json', JSON.stringify(this.errors, null, 2) + '\n');
    }
    return metaRes;
  }

  private dumpChunksToConsole(which: 'raw' | 'perf' | 'meta' | 'errors'): { ok: boolean; chunks: number } {
    const map: Record<typeof which, { file: string; data: string | null }> = {
      raw: { file: 'target-raw.json', data: this.targetRawJson },
      perf: { file: 'environment-performance.json', data: this.performanceJson },
      meta: { file: 'runtime-metadata.json', data: this.metadata ? JSON.stringify(this.metadata, null, 2) : null },
      errors: { file: 'error-log.json', data: JSON.stringify(this.errors, null, 2) },
    };
    const item = map[which];
    if (!item.data) {
      this.appendLog(`Chunk dump skipped: ${item.file} not ready`);
      return { ok: false, chunks: 0 };
    }
    const chunkSize = 8000;
    const total = Math.max(1, Math.ceil(item.data.length / chunkSize));
    const checksum = fnv1aHex(item.data);
    console.log(
      `[BE002_EXPORT_BEGIN|${item.file}|chars=${item.data.length}|bytes=${utf8ByteLength(item.data)}|chunks=${total}|fnv1a=${checksum}]`
    );
    for (let i = 0; i < total; i++) {
      const slice = item.data.slice(i * chunkSize, (i + 1) * chunkSize);
      console.log(`[BE002_EXPORT_CHUNK|${item.file}|${i + 1}/${total}]${slice}`);
    }
    console.log(`[BE002_EXPORT_END|${item.file}|fnv1a=${checksum}]`);
    this.appendLog(`Dumped ${item.file} to console in ${total} chunk(s) (fnv1a=${checksum})`);
    return { ok: true, chunks: total };
  }

  private async runCorrectnessSuite(): Promise<{ ok: boolean; bytes?: number; elapsedMs?: number; error?: StageErrorRecord }> {
    if (this.busy) return { ok: false };
    this.busy = true;
    this.setStatus('RUNNING_CORRECTNESS');
    this.appendLog('Starting runTargetAcceptance(targetInputs, runtimeLabel)...');
    await nextFrame();

    const t0 = this.timerProbe?.nowMs ? this.timerProbe.nowMs() : Date.now();
    try {
      const runtimeLabel = this.metadata?.runtimeLabel ?? 'unknown-runtime';
      const raw = runTargetAcceptance(targetInputs, runtimeLabel);
      const elapsedMs = Number(((this.timerProbe?.nowMs ? this.timerProbe.nowMs() : Date.now()) - t0).toFixed(3));
      const json = JSON.stringify(raw, null, 2) + '\n';
      this.targetRawJson = json;
      const bytes = utf8ByteLength(json);
      this.appendLog(
        `Correctness completed in ${elapsedMs} ms | schema=${raw.schema} | bytes=${bytes} | d05.rng=${raw.d05.rngOutcomes.length} | d05.smp=${raw.d05.sampleOutcomes.length} | d05.gold=${raw.d05.goldenOutcomes.length} | envCases=${raw.environment.cases.length}`
      );
      if (getWx()) {
        const saved = this.tryWriteWxFile('target-raw.json', json);
        this.appendLog(saved.detail);
      }
      this.setStatus('CORRECTNESS_DONE');
      this.refreshSummary();
      return { ok: true, bytes, elapsedMs };
    } catch (err) {
      const rec = this.recordError('CORRECTNESS_RUN', err);
      this.refreshSummary();
      return { ok: false, error: rec };
    } finally {
      this.busy = false;
    }
  }

  private async runPerformanceSuite(): Promise<{ ok: boolean; bytes?: number; elapsedMs?: number; error?: StageErrorRecord }> {
    if (this.busy) return { ok: false };
    this.busy = true;
    this.setStatus('RUNNING_PERFORMANCE');
    this.appendLog('Starting runEnvironmentPerformance(performanceInput, monotonicNowMs, timerLabel, runtimeLabel)...');
    await nextFrame();

    try {
      if (!this.timerProbe || !this.timerProbe.available || !this.timerProbe.nowMs) {
        throw new Error('Monotonic timer API unavailable in target runtime; refusing to fake performance with Date.now()');
      }
      const runtimeLabel = this.metadata?.runtimeLabel ?? 'unknown-runtime';
      const t0 = this.timerProbe.nowMs();
      const timing = runEnvironmentPerformance(
        performanceInput,
        this.timerProbe.nowMs,
        this.timerProbe.timerLabel,
        runtimeLabel
      );
      const elapsedMs = Number((this.timerProbe.nowMs() - t0).toFixed(3));
      const json = JSON.stringify(timing, null, 2) + '\n';
      this.performanceJson = json;
      const bytes = utf8ByteLength(json);

      let minCont = Infinity;
      let maxCont = 0;
      let maxSlice = 0;
      let slices = 0;
      for (let i = 0; i < timing.samples.length; i++) {
        const s = timing.samples[i];
        if (s.continuousMs < minCont) minCont = s.continuousMs;
        if (s.continuousMs > maxCont) maxCont = s.continuousMs;
        if (s.maxSliceMs > maxSlice) maxSlice = s.maxSliceMs;
        slices = s.slices;
      }
      this.appendLog(
        `24h Env Perf done in ${elapsedMs} ms | matchesContinuous=${timing.matchesContinuous} | cont=${minCont.toFixed(2)}..${maxCont.toFixed(2)} ms | maxSlice=${maxSlice.toFixed(2)} ms | slices=${slices} | bytes=${bytes}`
      );
      if (timing.issues.length > 0) {
        this.appendLog(`Perf issues: ${timing.issues.join('; ')}`);
      }
      if (getWx()) {
        const saved = this.tryWriteWxFile('environment-performance.json', json);
        this.appendLog(saved.detail);
      }
      this.setStatus('PERFORMANCE_DONE');
      this.refreshSummary();
      return { ok: true, bytes, elapsedMs };
    } catch (err) {
      const rec = this.recordError('PERFORMANCE_RUN', err);
      this.refreshSummary();
      return { ok: false, error: rec };
    } finally {
      this.busy = false;
    }
  }

  private async bootstrap(): Promise<void> {
    let whiteFrame: SpriteFrame;
    try {
      whiteFrame = await this.loadWhiteFrame();
    } catch (err) {
      this.recordError('RESOURCE_LOAD', err);
      return;
    }

    const platform = collectPlatformInfo();
    this.timerProbe = await probeMonotonicTimer();
    const wx = getWx();

    let hasBigInt = false;
    try {
      hasBigInt = typeof BigInt === 'function' && BigInt('9007199254740993') + 1n === 9007199254740994n;
    } catch {
      hasBigInt = false;
    }
    const hasDataView = typeof DataView === 'function';
    const hasDataViewBigUint64 = hasDataView && typeof DataView.prototype.getBigUint64 === 'function';

    this.metadata = {
      schema: 'be002-final-runtime-metadata-v1',
      final01CandidateSha: BE002_BUILD_META.final01CandidateSha,
      frozenCoreSha: BE002_BUILD_META.frozenCoreSha,
      buildId: BE002_BUILD_META.buildId,
      buildTimeUtc: BE002_BUILD_META.buildTimeUtc,
      buildTarget: BE002_BUILD_META.buildTarget,
      artifactManifestSha256: BE002_BUILD_META.artifactManifestSha256,
      cocosCreatorVersion: BE002_BUILD_META.cocosCreatorVersion,
      hostKind: platform.hostKind,
      runtimeLabel: platform.runtimeLabel,
      jsEngineVersion: platform.jsEngineVersion,
      startedAtUtc: new Date().toISOString(),
      capabilities: {
        hasBigInt,
        hasDataView,
        hasDataViewBigUint64,
        hasTextEncoder: typeof TextEncoder === 'function',
        hasWxGlobal: Boolean(wx),
        hasWxFileSystemManager: Boolean(wx && typeof wx.getFileSystemManager === 'function'),
        hasWxShareFileMessage: Boolean(wx && typeof wx.shareFileMessage === 'function'),
      },
      timer: {
        available: this.timerProbe.available,
        timerLabel: this.timerProbe.timerLabel,
        apiName: this.timerProbe.apiName,
        unit: this.timerProbe.unit,
        divider: this.timerProbe.divider,
        calibrationWallMs: this.timerProbe.calibrationWallMs,
        calibrationRawDelta: this.timerProbe.calibrationRawDelta,
        calibrationRatio: this.timerProbe.calibrationRatio,
        rawSample: this.timerProbe.rawSample,
      },
      platformDetails: platform.platformDetails,
    };

    this.buildUi(whiteFrame);
    this.setStatus('READY');
    this.refreshSummary();
    this.appendLog(`Initialized on ${this.metadata.hostKind}`);
    this.appendLog(`Candidate: ${BE002_BUILD_META.final01CandidateSha.slice(0, 12)} | Core: ${BE002_BUILD_META.frozenCoreSha.slice(0, 12)}`);
    this.appendLog(`Timer: ${this.timerProbe.timerLabel}`);
    this.appendLog(`BigInt=${hasBigInt}, DataView=${hasDataView}, BigUint64=${hasDataViewBigUint64}`);

    if (wx) {
      const metaSave = this.tryWriteWxFile('runtime-metadata.json', JSON.stringify(this.metadata, null, 2) + '\n');
      this.appendLog(metaSave.detail);
    }

    const harness: Be002GlobalHarness = {
      ready: true,
      buildMeta: BE002_BUILD_META,
      getStatus: () => ({
        status: this.status,
        busy: this.busy,
        hostKind: this.metadata?.hostKind ?? null,
        runtimeLabel: this.metadata?.runtimeLabel ?? null,
        targetRawBytes: this.targetRawJson ? utf8ByteLength(this.targetRawJson) : 0,
        performanceBytes: this.performanceJson ? utf8ByteLength(this.performanceJson) : 0,
        errorCount: this.errors.length,
        errors: this.errors.slice(),
      }),
      getRuntimeMetadata: () => this.metadata,
      getTargetRawJson: () => this.targetRawJson,
      getPerformanceJson: () => this.performanceJson,
      getErrorLogJson: () => JSON.stringify(this.errors, null, 2) + '\n',
      runCorrectness: () => this.runCorrectnessSuite(),
      runPerformance: () => this.runPerformanceSuite(),
      exportTargetRaw: () => this.exportJsonFile('target-raw.json', this.targetRawJson),
      exportPerformance: () => this.exportJsonFile('environment-performance.json', this.performanceJson),
      exportMetadataAndErrors: async () => {
        const metaRes = await this.exportJsonFile(
          'runtime-metadata.json',
          this.metadata ? JSON.stringify(this.metadata, null, 2) + '\n' : null
        );
        if (this.errors.length > 0) {
          await this.exportJsonFile('error-log.json', JSON.stringify(this.errors, null, 2) + '\n');
        }
        return metaRes;
      },
      dumpChunksToConsole: (which) => this.dumpChunksToConsole(which),
    };
    (globalThis as { __BE002_ACCEPTANCE__?: Be002GlobalHarness }).__BE002_ACCEPTANCE__ = harness;
  }

  private buildUi(whiteFrame: SpriteFrame): void {
    const root = createPanel('Be002Root', 720, 1280, PALETTE.bg, whiteFrame);
    const widget = root.addComponent(Widget);
    widget.isAlignTop = true;
    widget.isAlignBottom = true;
    widget.isAlignLeft = true;
    widget.isAlignRight = true;
    widget.top = 0;
    widget.bottom = 0;
    widget.left = 0;
    widget.right = 0;
    this.node.addChild(root);

    // Header card
    const header = createPanel('HeaderCard', 680, 236, PALETTE.card, whiteFrame);
    header.setPosition(0, 500, 0);
    root.addChild(header);

    const { node: titleNode } = createLabel(
      'TitleLabel',
      'BE-002 FINAL-02 Cross-Runtime Acceptance',
      648,
      36,
      24,
      PALETTE.accent,
      HorizontalTextAlignment.LEFT,
      VerticalTextAlignment.CENTER,
      Overflow.SHRINK,
      true
    );
    titleNode.setPosition(0, 88, 0);
    header.addChild(titleNode);

    const { node: statusNode, label: statusLabel } = createLabel(
      'StatusLabel',
      'STATUS: BOOTING',
      648,
      30,
      20,
      PALETTE.warn,
      HorizontalTextAlignment.LEFT,
      VerticalTextAlignment.CENTER,
      Overflow.SHRINK,
      true
    );
    statusNode.setPosition(0, 52, 0);
    header.addChild(statusNode);
    this.statusLabel = statusLabel;

    const metaText = this.metadata
      ? [
          `FINAL-01 SHA: ${this.metadata.final01CandidateSha}`,
          `Frozen Core:  ${this.metadata.frozenCoreSha}`,
          `Build: ${this.metadata.buildTarget} | ${this.metadata.buildId} | Manifest: ${this.metadata.artifactManifestSha256.slice(0, 16)}...`,
          `Host: ${this.metadata.hostKind} | BigInt=${this.metadata.capabilities.hasBigInt} | DataView=${this.metadata.capabilities.hasDataView}`,
          `Timer: ${this.metadata.timer.timerLabel}`,
          `Label: ${this.metadata.runtimeLabel}`,
        ].join('\n')
      : 'Collecting runtime metadata...';

    const { node: metaNode, label: metaLabel } = createLabel(
      'MetaLabel',
      metaText,
      648,
      144,
      15,
      PALETTE.text,
      HorizontalTextAlignment.LEFT,
      VerticalTextAlignment.TOP,
      Overflow.SHRINK,
      false
    );
    metaNode.setPosition(0, -34, 0);
    header.addChild(metaNode);
    this.metaLabel = metaLabel;

    // Summary card
    const summaryCard = createPanel('SummaryCard', 680, 102, PALETTE.cardAlt, whiteFrame);
    summaryCard.setPosition(0, 320, 0);
    root.addChild(summaryCard);

    const { node: summaryNode, label: summaryLabel } = createLabel(
      'SummaryLabel',
      'Loading...',
      648,
      86,
      16,
      PALETTE.text,
      HorizontalTextAlignment.LEFT,
      VerticalTextAlignment.TOP,
      Overflow.SHRINK,
      false
    );
    summaryCard.addChild(summaryNode);
    this.summaryLabel = summaryLabel;

    // Action buttons grid (3 rows x 2 cols)
    const btnConfigs: Array<{ name: string; text: string; color: Color; x: number; y: number; action: () => void }> = [
      {
        name: 'BtnRunCorrectness',
        text: '1. Run Correctness',
        color: PALETTE.primary,
        x: -174,
        y: 222,
        action: () => {
          void this.runCorrectnessSuite();
        },
      },
      {
        name: 'BtnExportRaw',
        text: '2. Export target-raw.json',
        color: PALETTE.secondary,
        x: 174,
        y: 222,
        action: () => {
          void this.exportJsonFile('target-raw.json', this.targetRawJson);
        },
      },
      {
        name: 'BtnRunPerf',
        text: '3. Run 24h Env Perf',
        color: PALETTE.primary,
        x: -174,
        y: 148,
        action: () => {
          void this.runPerformanceSuite();
        },
      },
      {
        name: 'BtnExportPerf',
        text: '4. Export env-perf.json',
        color: PALETTE.secondary,
        x: 174,
        y: 148,
        action: () => {
          void this.exportJsonFile('environment-performance.json', this.performanceJson);
        },
      },
      {
        name: 'BtnExportMeta',
        text: '5. Copy ALL / Meta JSON',
        color: PALETTE.cardAlt,
        x: -174,
        y: 74,
        action: () => {
          void this.exportAllBundleOrMetadata();
        },
      },
      {
        name: 'BtnDumpChunks',
        text: '6. Console Chunk Dump',
        color: PALETTE.cardAlt,
        x: 174,
        y: 74,
        action: () => {
          this.dumpChunksToConsole('meta');
          if (this.targetRawJson) this.dumpChunksToConsole('raw');
          if (this.performanceJson) this.dumpChunksToConsole('perf');
          if (this.errors.length > 0) this.dumpChunksToConsole('errors');
        },
      },
    ];

    for (let i = 0; i < btnConfigs.length; i++) {
      const cfg = btnConfigs[i];
      const btn = createButton(cfg.name, cfg.text, 332, 60, cfg.color, whiteFrame, cfg.action, 19);
      btn.node.setPosition(cfg.x, cfg.y, 0);
      root.addChild(btn.node);
    }

    // Scrollable execution log & error panel
    const logPanel = createPanel('LogPanel', 680, 620, PALETTE.card, whiteFrame);
    logPanel.setPosition(0, -296, 0);
    root.addChild(logPanel);

    const sv = logPanel.addComponent(ScrollView);
    sv.horizontal = false;
    sv.vertical = true;
    sv.inertia = true;

    const viewport = createUiNode('LogViewport', 660, 600);
    const mask = viewport.addComponent(Mask);
    mask.type = Mask.Type.GRAPHICS_RECT;
    logPanel.addChild(viewport);

    const content = createUiNode('LogContent', 644, 600);
    const contentTf = content.getComponent(UITransform)!;
    contentTf.setAnchorPoint(0.5, 1);
    content.setPosition(0, 300, 0);
    const layout = content.addComponent(Layout);
    layout.type = Layout.Type.VERTICAL;
    layout.resizeMode = Layout.ResizeMode.CONTAINER;
    viewport.addChild(content);
    sv.content = content;
    this.logScroll = sv;

    const { node: logNode, label: logLabel } = createLabel(
      'LogText',
      'Booting BE-002 acceptance harness...',
      636,
      580,
      15,
      PALETTE.text,
      HorizontalTextAlignment.LEFT,
      VerticalTextAlignment.TOP,
      Overflow.RESIZE_HEIGHT,
      false
    );
    content.addChild(logNode);
    this.logLabel = logLabel;
  }
}
