/**
 * Node-only ambient TypeScript declarations for `'cc'` used strictly by FE-UI-002 tests.
 */
declare module 'cc' {
  export class Color {
    r: number;
    g: number;
    b: number;
    a: number;
    static readonly WHITE: Color;
    constructor(r?: number, g?: number, b?: number, a?: number);
    clone(): Color;
  }

  export class Vec3 {
    x: number;
    y: number;
    z: number;
    constructor(x?: number, y?: number, z?: number);
  }

  export class Size {
    width: number;
    height: number;
    constructor(width?: number, height?: number);
  }

  export class SpriteFrame {
    name: string;
    constructor(name?: string);
  }

  export enum HorizontalTextAlignment {
    LEFT = 0,
    CENTER = 1,
    RIGHT = 2,
  }

  export enum VerticalTextAlignment {
    TOP = 0,
    CENTER = 1,
    BOTTOM = 2,
  }

  export enum Overflow {
    NONE = 0,
    CLAMP = 1,
    SHRINK = 2,
    RESIZE_HEIGHT = 3,
  }

  export const Layers: {
    readonly Enum: {
      readonly UI_2D: number;
    };
  };

  export const _decorator: {
    ccclass(name?: string): (ctor: unknown) => void;
  };

  export const sys: {
    getSafeAreaRect?(): { x: number; y: number; width: number; height: number } | null;
  };

  export const view: {
    getVisibleSize(): { width: number; height: number };
    on(event: string, cb: () => void): void;
    off(event: string, cb: () => void): void;
  };

  export class Component {
    node!: Node;
    enabled: boolean;
  }

  export class UITransform extends Component {
    width: number;
    height: number;
    anchorX: number;
    anchorY: number;
    setContentSize(size: Size | number, height?: number): void;
    setAnchorPoint(x: number, y: number): void;
  }

  export class Sprite extends Component {
    static readonly Type: {
      readonly SIMPLE: number;
      readonly SLICED: number;
    };
    static readonly SizeMode: {
      readonly CUSTOM: number;
      readonly TRIMMED: number;
      readonly RAW: number;
    };
    type: number;
    sizeMode: number;
    spriteFrame: SpriteFrame | null;
    color: Color;
  }

  export class Graphics extends Component {
    fillColor: Color;
    strokeColor: Color;
    lineWidth: number;
    clear(): void;
    rect(x: number, y: number, w: number, h: number): void;
    roundRect(x: number, y: number, w: number, h: number, r: number): void;
    circle(cx: number, cy: number, r: number): void;
    ellipse(cx: number, cy: number, rx: number, ry: number): void;
    moveTo(x: number, y: number): void;
    lineTo(x: number, y: number): void;
    quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void;
    close(): void;
    fill(): void;
    stroke(): void;
  }

  export class Label extends Component {
    static readonly Overflow: typeof Overflow;
    static readonly HorizontalAlign: typeof HorizontalTextAlignment;
    static readonly VerticalAlign: typeof VerticalTextAlignment;
    string: string;
    fontSize: number;
    lineHeight: number;
    color: Color;
    horizontalAlign: number;
    verticalAlign: number;
    overflow: number;
    isBold: boolean;
  }

  export class Button extends Component {
    static readonly EventType: {
      readonly CLICK: string;
    };
    static readonly Transition: {
      readonly NONE: number;
      readonly COLOR: number;
      readonly SPRITE: number;
      readonly SCALE: number;
    };
    transition: number;
    zoomScale: number;
    interactable: boolean;
    target: Node | null;
  }

  export class Layout extends Component {
    static readonly Type: {
      readonly NONE: number;
      readonly HORIZONTAL: number;
      readonly VERTICAL: number;
      readonly GRID: number;
    };
    static readonly ResizeMode: {
      readonly NONE: number;
      readonly CONTAINER: number;
      readonly CHILDREN: number;
    };
    type: number;
    resizeMode: number;
    spacingX: number;
    spacingY: number;
    paddingLeft: number;
    paddingRight: number;
    paddingTop: number;
    paddingBottom: number;
    affectedByScale: boolean;
    updateLayout(): void;
  }

  export class Widget extends Component {
    static readonly AlignMode: {
      readonly ONCE: number;
      readonly ON_WINDOW_RESIZE: number;
      readonly ALWAYS: number;
    };
    isAlignTop: boolean;
    isAlignBottom: boolean;
    isAlignLeft: boolean;
    isAlignRight: boolean;
    top: number;
    bottom: number;
    left: number;
    right: number;
    alignMode: number;
  }

  export class UIOpacity extends Component {
    opacity: number;
  }

  export class BlockInputEvents extends Component {}

  export class Mask extends Component {
    static readonly Type: {
      readonly GRAPHICS_RECT: number;
    };
    type: number;
  }

  export class ScrollView extends Component {
    horizontal: boolean;
    vertical: boolean;
    inertia: boolean;
    brake: number;
    elastic: boolean;
    bounceDuration: number;
    content: Node | null;
    scrollToTop(timeInSecond?: number): void;
  }

  export class Node {
    name: string;
    layer: number;
    active: boolean;
    parent: Node | null;
    readonly children: Node[];
    position: Vec3;
    scale: Vec3;
    constructor(name?: string);
    addChild(child: Node): void;
    removeAllChildren(): void;
    getChildByName(name: string): Node | null;
    addComponent<T extends Component>(ctor: new (...args: never[]) => T): T;
    getComponent<T extends Component>(ctor: new (...args: never[]) => T): T | null;
    setPosition(x: number | Vec3, y?: number, z?: number): void;
    setScale(x: number | Vec3, y?: number, z?: number): void;
    on(type: string, callback: (...args: unknown[]) => void, target?: unknown): void;
    off(type: string, callback?: (...args: unknown[]) => void, target?: unknown): void;
    emit(type: string, ...args: unknown[]): void;
  }

  export class Tween {
    static stopAllByTarget(target?: unknown): void;
    to(duration: number, props: Record<string, unknown>, opts?: Record<string, unknown>): this;
    delay(duration: number): this;
    call(cb: () => void): this;
    stop(): this;
    repeatForever(action?: Tween): this;
    start(): this;
  }

  export function tween(target?: unknown): Tween;

  export function isValid(value: unknown, strict?: boolean): boolean;

  export const resources: {
    load<T>(
      path: string,
      type: new (...args: never[]) => T,
      onComplete: (err: Error | null, asset: T | null) => void
    ): void;
  };
}
