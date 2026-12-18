import { Color, Component, Tween } from '../fe-ui-001/cc-test-shim.mjs';

export * from '../fe-ui-001/cc-test-shim.mjs';

if (!Tween.prototype.delay) {
  Tween.prototype.delay = function () {
    return this;
  };
}
if (!Tween.prototype.call) {
  Tween.prototype.call = function () {
    return this;
  };
}

export class Graphics extends Component {
  constructor() {
    super();
    this.fillColor = Color.WHITE.clone();
    this.strokeColor = Color.WHITE.clone();
    this.lineWidth = 1;
  }
  clear() {}
  rect() {}
  roundRect() {}
  circle() {}
  ellipse() {}
  moveTo() {}
  lineTo() {}
  quadraticCurveTo() {}
  close() {}
  fill() {}
  stroke() {}
}

export const _decorator = {
  ccclass: () => () => {},
};

export const sys = {};

export const view = {
  getVisibleSize() {
    return { width: 720, height: 1280 };
  },
  on() {},
  off() {},
};
