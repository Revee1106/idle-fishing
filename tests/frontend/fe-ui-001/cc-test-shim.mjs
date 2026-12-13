/**
 * Node-only minimal runtime shim for `'cc'` so FE-UI-001 tests can instantiate
 * and click real Cocos TypeScript UI classes (`WarehousePanel`, `ConfirmDialog`)
 * without modifying any production UI or build files.
 */
export class Color {
  constructor(r = 255, g = 255, b = 255, a = 255) {
    this.r = r;
    this.g = g;
    this.b = b;
    this.a = a;
  }
  clone() {
    return new Color(this.r, this.g, this.b, this.a);
  }
}
Color.WHITE = new Color(255, 255, 255, 255);

export class Vec3 {
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
}

export class Size {
  constructor(width = 0, height = 0) {
    this.width = width;
    this.height = height;
  }
}

export class SpriteFrame {
  constructor(name = 'mock-sprite-frame') {
    this.name = name;
  }
}

export const HorizontalTextAlignment = Object.freeze({ LEFT: 0, CENTER: 1, RIGHT: 2 });
export const VerticalTextAlignment = Object.freeze({ TOP: 0, CENTER: 1, BOTTOM: 2 });
export const Overflow = Object.freeze({ NONE: 0, CLAMP: 1, SHRINK: 2, RESIZE_HEIGHT: 3 });
export const Layers = Object.freeze({ Enum: Object.freeze({ UI_2D: 1 << 25 }) });

export class Component {
  constructor() {
    this.node = null;
    this.enabled = true;
  }
}

export class UITransform extends Component {
  constructor() {
    super();
    this.width = 0;
    this.height = 0;
    this.anchorX = 0.5;
    this.anchorY = 0.5;
  }
  setContentSize(sizeOrW, height) {
    if (typeof sizeOrW === 'number') {
      this.width = sizeOrW;
      this.height = height ?? this.height;
    } else if (sizeOrW) {
      this.width = sizeOrW.width;
      this.height = sizeOrW.height;
    }
  }
  setAnchorPoint(x, y) {
    this.anchorX = x;
    this.anchorY = y;
  }
}

export class Sprite extends Component {
  constructor() {
    super();
    this.type = Sprite.Type.SIMPLE;
    this.sizeMode = Sprite.SizeMode.CUSTOM;
    this.spriteFrame = null;
    this.color = Color.WHITE.clone();
  }
}
Sprite.Type = Object.freeze({ SIMPLE: 0, SLICED: 1 });
Sprite.SizeMode = Object.freeze({ CUSTOM: 0, TRIMMED: 1, RAW: 2 });

export class Label extends Component {
  constructor() {
    super();
    this.string = '';
    this.fontSize = 20;
    this.lineHeight = 24;
    this.color = Color.WHITE.clone();
    this.horizontalAlign = HorizontalTextAlignment.LEFT;
    this.verticalAlign = VerticalTextAlignment.CENTER;
    this.overflow = Overflow.NONE;
    this.isBold = false;
  }
}
Label.Overflow = Overflow;
Label.HorizontalAlign = HorizontalTextAlignment;
Label.VerticalAlign = VerticalTextAlignment;

export class Button extends Component {
  constructor() {
    super();
    this.transition = Button.Transition.NONE;
    this.zoomScale = 1;
    this.interactable = true;
    this.target = null;
  }
}
Button.EventType = Object.freeze({ CLICK: 'click' });
Button.Transition = Object.freeze({ NONE: 0, COLOR: 1, SPRITE: 2, SCALE: 3 });

export class Layout extends Component {
  constructor() {
    super();
    this.type = Layout.Type.NONE;
    this.resizeMode = Layout.ResizeMode.NONE;
    this.spacingX = 0;
    this.spacingY = 0;
    this.paddingLeft = 0;
    this.paddingRight = 0;
    this.paddingTop = 0;
    this.paddingBottom = 0;
    this.affectedByScale = false;
  }
  updateLayout() {}
}
Layout.Type = Object.freeze({ NONE: 0, HORIZONTAL: 1, VERTICAL: 2, GRID: 3 });
Layout.ResizeMode = Object.freeze({ NONE: 0, CONTAINER: 1, CHILDREN: 2 });

export class Widget extends Component {
  constructor() {
    super();
    this.isAlignTop = false;
    this.isAlignBottom = false;
    this.isAlignLeft = false;
    this.isAlignRight = false;
    this.top = 0;
    this.bottom = 0;
    this.left = 0;
    this.right = 0;
    this.alignMode = Widget.AlignMode.ONCE;
  }
}
Widget.AlignMode = Object.freeze({ ONCE: 0, ON_WINDOW_RESIZE: 1, ALWAYS: 2 });

export class UIOpacity extends Component {
  constructor() {
    super();
    this.opacity = 255;
  }
}

export class BlockInputEvents extends Component {}

export class Mask extends Component {
  constructor() {
    super();
    this.type = Mask.Type.GRAPHICS_RECT;
  }
}
Mask.Type = Object.freeze({ GRAPHICS_RECT: 0 });

export class ScrollView extends Component {
  constructor() {
    super();
    this.horizontal = false;
    this.vertical = true;
    this.inertia = true;
    this.brake = 0.75;
    this.elastic = true;
    this.bounceDuration = 0.23;
    this.content = null;
  }
  scrollToTop() {}
}

export class Node {
  constructor(name = 'Node') {
    this.name = name;
    this.layer = Layers.Enum.UI_2D;
    this.active = true;
    this.parent = null;
    this.children = [];
    this._components = [];
    this._listeners = new Map();
    this.position = new Vec3(0, 0, 0);
    this.scale = new Vec3(1, 1, 1);
  }
  addChild(child) {
    child.parent = this;
    this.children.push(child);
  }
  removeAllChildren() {
    for (const c of this.children) c.parent = null;
    this.children.length = 0;
  }
  getChildByName(name) {
    return this.children.find((c) => c.name === name) ?? null;
  }
  addComponent(Ctor) {
    const inst = new Ctor();
    inst.node = this;
    this._components.push(inst);
    return inst;
  }
  getComponent(Ctor) {
    return this._components.find((c) => c instanceof Ctor) ?? null;
  }
  setPosition(xOrVec, y = 0, z = 0) {
    if (typeof xOrVec === 'number') this.position = new Vec3(xOrVec, y, z);
    else if (xOrVec) this.position = new Vec3(xOrVec.x, xOrVec.y, xOrVec.z);
  }
  setScale(xOrVec, y = 1, z = 1) {
    if (typeof xOrVec === 'number') this.scale = new Vec3(xOrVec, y, z);
    else if (xOrVec) this.scale = new Vec3(xOrVec.x, xOrVec.y, xOrVec.z);
  }
  on(type, cb, target) {
    const list = this._listeners.get(type) ?? [];
    list.push({ cb, target });
    this._listeners.set(type, list);
  }
  off(type, cb, target) {
    if (!cb) {
      this._listeners.delete(type);
      return;
    }
    const list = this._listeners.get(type) ?? [];
    this._listeners.set(
      type,
      list.filter((entry) => entry.cb !== cb || entry.target !== target)
    );
  }
  emit(type, ...args) {
    const list = this._listeners.get(type) ?? [];
    for (const entry of [...list]) {
      entry.cb.apply(entry.target ?? this, args);
    }
  }
}

export class Tween {
  static stopAllByTarget() {}
  to() {
    return this;
  }
  stop() {
    return this;
  }
  repeatForever() {
    return this;
  }
  start() {
    return this;
  }
}

export function tween() {
  return new Tween();
}

export function isValid(value) {
  return Boolean(value);
}

export const resources = {
  load() {
    // No-op in headless Node unit tests; UI components use clean fallback sprites.
  },
};
