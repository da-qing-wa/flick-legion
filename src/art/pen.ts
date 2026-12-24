export const INK = '#2b1b14';

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return [c, c.getContext('2d')!];
}

/** Bold outline, flat color and one offset shadow: every character and prop is drawn this way. */
export class Pen {
  readonly ctx: CanvasRenderingContext2D;
  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
    ctx.lineJoin = ctx.lineCap = 'round';
  }

  shape(path: Path2D, fill: string, shade?: string, line = 5, shift: [number, number] = [7, -6]): this {
    const { ctx } = this;
    ctx.fillStyle = shade ?? fill;
    ctx.fill(path);
    if (shade) {
      ctx.save();
      ctx.clip(path);
      ctx.translate(...shift);
      ctx.fillStyle = fill;
      ctx.fill(path);
      ctx.restore();
    }
    return line ? this.outline(path, line) : this;
  }

  outline(path: Path2D, line = 5, color = INK): this {
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = line;
    this.ctx.stroke(path);
    return this;
  }

  /** A thick outlined line, for shafts and bow limbs. */
  rod(d: string, color: string, width: number, line = 4): this {
    const p = new Path2D(d);
    return this.outline(p, width + line * 2).outline(p, width, color);
  }

  at(x: number, y: number, rot: number, draw: () => void, sx = 1, sy = sx): this {
    this.ctx.save();
    this.ctx.translate(x, y);
    this.ctx.rotate(rot);
    this.ctx.scale(sx, sy);
    draw();
    this.ctx.restore();
    return this;
  }
}

export const path = (d: string) => new Path2D(d);

export function ellipse(x: number, y: number, rx: number, ry = rx, rot = 0): Path2D {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  return p;
}

export function rounded(x: number, y: number, w: number, h: number, r: number): Path2D {
  const p = new Path2D();
  p.roundRect(x, y, w, h, r);
  return p;
}
