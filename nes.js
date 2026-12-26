// NES (NTSC) 模擬器核心：CPU 2A03、PPU 2C02、APU 與卡帶 mapper。不依賴 DOM，瀏覽器與 Node 都能用。
(function (root) {
'use strict';

/* ---------- 卡帶 ---------- */
const MIRROR = [[0, 0, 1, 1], [0, 1, 0, 1], [0, 0, 0, 0], [1, 1, 1, 1], [0, 1, 2, 3]];
const H = 0, V = 1, ONE_LO = 2, ONE_HI = 3, FOUR = 4;

class Cart {
  constructor(bytes) {
    if (bytes.length < 16 || bytes[0] !== 0x4e || bytes[1] !== 0x45 || bytes[2] !== 0x53 || bytes[3] !== 0x1a)
      throw new Error('這不是 iNES 格式的 .nes 檔');
    const nes2 = (bytes[7] & 0x0c) === 0x08;
    // 舊工具會在第 7～15 位元組塞簽名，這時高位 mapper 不可信
    const dirty = !nes2 && (bytes[12] || bytes[13] || bytes[14] || bytes[15]);
    this.id = (bytes[6] >> 4) | (dirty ? 0 : bytes[7] & 0xf0) | (nes2 ? (bytes[8] & 15) << 8 : 0);
    const prgLen = (bytes[4] | (nes2 ? (bytes[9] & 15) << 8 : 0)) * 0x4000;
    const chrLen = (bytes[5] | (nes2 ? (bytes[9] >> 4) << 8 : 0)) * 0x2000;
    const at = 16 + (bytes[6] & 4 ? 512 : 0);
    if (!prgLen || bytes.length < at + prgLen) throw new Error('ROM 檔案不完整');
    this.rom = { prg: bytes.slice(at, at + prgLen), chr: null };
    this.chrIsRam = !chrLen;
    if (chrLen) { this.rom.chr = new Uint8Array(chrLen); this.rom.chr.set(bytes.subarray(at + prgLen, at + prgLen + chrLen)); }
    this.chrRam = new Uint8Array(chrLen ? 0 : 0x8000);
    this.battery = !!(bytes[6] & 2);
    this.wram = new Uint8Array(0x8000);
    this.wramBank = 0;
    this.wramOn = true;
    this.fixedMirror = bytes[6] & 8 ? FOUR : bytes[6] & 1;
    this.mirror = this.fixedMirror;
    this.prgMap = new Int32Array(4);
    this.chrMap = new Int32Array(8);
    this.irq = false;
    this.usesA12 = false;
    this.busConflict = false;
    this.prg32(0);
    this.prg16(1, -1);
    this.chr8(0);
    this.init();
  }
  get chr() { return this.chrIsRam ? this.chrRam : this.rom.chr; }
  prg8(slot, bank) { const n = this.rom.prg.length >> 13; this.prgMap[slot] = (((bank % n) + n) % n) << 13; }
  prg16(slot, bank) { this.prg8(slot * 2, bank * 2); this.prg8(slot * 2 + 1, bank * 2 + 1); }
  prg32(bank) { for (let i = 0; i < 4; i++) this.prg8(i, bank * 4 + i); }
  chr1(slot, bank) { this.chrMap[slot] = (bank % (this.chr.length >> 10)) << 10; }
  chr4(slot, bank) { for (let i = 0; i < 4; i++) this.chr1(slot * 4 + i, bank * 4 + i); }
  chr8(bank) { for (let i = 0; i < 8; i++) this.chr1(i, bank * 8 + i); }
  init() {}
  write() {}
  a12() {}
  read(a) {
    if (a >= 0x8000) return this.rom.prg[this.prgMap[(a >> 13) & 3] + (a & 0x1fff)];
    if (a >= 0x6000) return this.wramOn ? this.wram[this.wramBank + (a & 0x1fff)] : a >> 8;
    return a >> 8;
  }
  cpuWrite(a, v, cycle) {
    if (a >= 0x8000) this.write(a, this.busConflict ? v & this.read(a) : v, cycle);
    else if (a >= 0x6000 && this.wramOn && !this.wramLock) this.wram[this.wramBank + (a & 0x1fff)] = v;
  }
}

class MMC1 extends Cart {
  init() { this.sr = 0; this.n = 0; this.last = -9; this.ctrl = 0x0c; this.c0 = this.c1 = this.p = 0; this.sync(); }
  write(a, v, cycle) {
    const back2back = cycle - this.last === 1;
    this.last = cycle;
    if (v & 0x80) { this.n = this.sr = 0; this.ctrl |= 0x0c; this.sync(); return; }
    if (back2back) return;               // RMW 指令的第二次寫入會被忽略
    this.sr |= (v & 1) << this.n;
    if (++this.n < 5) return;
    const r = (a >> 13) & 3;
    if (r === 0) this.ctrl = this.sr; else if (r === 1) this.c0 = this.sr; else if (r === 2) this.c1 = this.sr; else this.p = this.sr;
    this.n = this.sr = 0;
    this.sync();
  }
  sync() {
    this.mirror = [ONE_LO, ONE_HI, V, H][this.ctrl & 3];
    const outer = this.rom.prg.length > 0x40000 ? this.c0 & 16 : 0, b = this.p & 15, m = (this.ctrl >> 2) & 3;
    if (m < 2) { this.prg16(0, outer | (b & 14)); this.prg16(1, outer | b | 1); }
    else if (m === 2) { this.prg16(0, outer); this.prg16(1, outer | b); }
    else { this.prg16(0, outer | b); this.prg16(1, outer | 15); }
    if (this.ctrl & 16) { this.chr4(0, this.c0); this.chr4(1, this.c1); } else this.chr8(this.c0 >> 1);
    this.wramOn = !(this.p & 16);
    if (this.chrIsRam) this.wramBank = ((this.c0 >> 2) & 3) << 13;
  }
}
class UxROM extends Cart { write(a, v) { this.prg16(0, v); } }
class CNROM extends Cart { init() { this.busConflict = true; } write(a, v) { this.chr8(v); } }
class AxROM extends Cart {
  init() { this.mirror = ONE_LO; this.prg32(0); }
  write(a, v) { this.prg32(v & 7); this.mirror = v & 16 ? ONE_HI : ONE_LO; }
}
class GxROM extends Cart { init() { this.prg32(0); } write(a, v) { this.prg32((v >> 4) & 3); this.chr8(v & 3); } }
class ColorDreams extends Cart { init() { this.prg32(0); } write(a, v) { this.prg32(v & 3); this.chr8(v >> 4); } }
class Camerica extends Cart { write(a, v) { if (a >= 0xc000) this.prg16(0, v); } }

class MMC3 extends Cart {
  init() {
    this.usesA12 = true; this.sel = 0; this.r = new Uint8Array([0, 2, 4, 5, 6, 7, 0, 1]);
    this.latch = this.count = 0; this.reload = this.irqOn = false; this.lowAt = 0; this.high = false; this.wramLock = false;
    this.sync();
  }
  write(a, v) {
    switch (a & 0xe001) {
      case 0x8000: this.sel = v; this.sync(); break;
      case 0x8001: this.r[this.sel & 7] = v; this.sync(); break;
      case 0xa000: if (this.fixedMirror !== FOUR) this.mirror = v & 1 ? H : V; break;
      case 0xa001: this.wramOn = !!(v & 0x80); this.wramLock = !!(v & 0x40); break;
      case 0xc000: this.latch = v; break;
      case 0xc001: this.count = 0; this.reload = true; break;
      case 0xe000: this.irqOn = false; this.irq = false; break;
      case 0xe001: this.irqOn = true; break;
    }
  }
  sync() {
    const r = this.r, c = this.sel & 0x80 ? 4 : 0, p = this.sel & 0x40;
    this.prg8(0, p ? -2 : r[6] & 63); this.prg8(1, r[7] & 63); this.prg8(2, p ? r[6] & 63 : -2); this.prg8(3, -1);
    this.chr1(c, r[0] & 254); this.chr1(c + 1, r[0] | 1); this.chr1(c + 2, r[1] & 254); this.chr1(c + 3, r[1] | 1);
    for (let i = 0; i < 4; i++) this.chr1((c ^ 4) + i, r[2 + i]);
  }
  a12(addr, dot) {                       // PPU 位址線 A12 由低升高時計一條掃描線
    if (addr & 0x1000) {
      if (!this.high && dot - this.lowAt >= 10) {
        if (this.count === 0 || this.reload) { this.count = this.latch; this.reload = false; } else this.count--;
        if (this.count === 0 && this.irqOn) this.irq = true;
      }
      this.high = true;
    } else { if (this.high) this.lowAt = dot; this.high = false; }
  }
}
const MAPPERS = { 0: Cart, 1: MMC1, 2: UxROM, 3: CNROM, 4: MMC3, 7: AxROM, 11: ColorDreams, 66: GxROM, 71: Camerica };
function insert(bytes) {
  const probe = new Cart(bytes), M = MAPPERS[probe.id];
  if (!M) throw new Error('尚未支援這種卡帶（mapper ' + probe.id + '）');
  return M === Cart ? probe : new M(bytes);
}

/* ---------- PPU ---------- */
const RGB = ('666666002A881412A73B00A45C007E6E00406C0600561D003335000B4800005200004F0800404D000000000000000000' +
  'ADADAD155FD94240FF7527FEA01ACCB71E7BB53120994E006B6D003887000C9300008F32007C8D000000000000000000' +
  'FFFEFF64B0FF9290FFC676FFF36AFFFE6ECCFE8170EA9E22BCBE0088D8005CE43045E08248CDDE4F4F4F000000000000' +
  'FFFEFFC0DFFFD3D2FFE8C8FFFBC2FFFEC4EAFECCC5F7D8A5E4E594CFEF96BDF4ABB3F3CCB5EBF2B8B8B8000000000000').match(/../g).map(h => parseInt(h, 16));
const COLORS = new Uint32Array(512);     // [強調位元 3][顏色 6] → ABGR
for (let i = 0; i < 512; i++) {
  const e = i >> 6, c = (i & 63) * 3, dim = k => (e && !(e & k) ? 0.75 : 1);
  COLORS[i] = (0xff000000 | (RGB[c + 2] * dim(4)) << 16 | (RGB[c + 1] * dim(2)) << 8 | RGB[c] * dim(1)) >>> 0;
}
const FLIP = new Uint8Array(256).map((_, i) => { let r = 0; for (let b = 0; b < 8; b++) if (i & (1 << b)) r |= 128 >> b; return r; });

class PPU {
  constructor(nes) {
    this.nes = nes;
    this.frame = new Uint32Array(256 * 240);
    this.vram = new Uint8Array(0x1000); this.pal = new Uint8Array(32); this.oam = new Uint8Array(256);
    this.line = new Uint8Array(256);     // 下一條掃描線的精靈：顏色 | 背後 0x20 | 0 號 0x40
    this.sec = new Uint8Array(32); this.secN = 0; this.sec0 = false; this.spLo = 0;
    this.sl = 0; this.dot = 0; this.odd = false; this.frames = 0; this.clock = 0;
    this.ctrl = this.mask = this.oamAddr = this.bus = this.buf = 0;
    this.vbl = this.hit = this.over = false; this.noVbl = false; this.on = false;
    this.v = this.t = this.x = this.w = 0;
    this.nt = this.at = this.lo = this.hi = 0; this.sLo = this.sHi = this.aLo = this.aHi = 0;
  }
  read(a) {
    const cart = this.nes.cart;
    a &= 0x3fff;
    if (cart.usesA12) cart.a12(a, this.clock);
    if (a < 0x2000) return cart.chr[cart.chrMap[a >> 10] + (a & 1023)];
    if (a < 0x3f00) return this.vram[(MIRROR[cart.mirror][(a >> 10) & 3] << 10) | (a & 1023)];
    return this.pal[a & 3 ? a & 31 : a & 15];
  }
  write(a, v) {
    const cart = this.nes.cart;
    a &= 0x3fff;
    if (a < 0x2000) { if (cart.chrIsRam) cart.chrRam[cart.chrMap[a >> 10] + (a & 1023)] = v; }
    else if (a < 0x3f00) this.vram[(MIRROR[cart.mirror][(a >> 10) & 3] << 10) | (a & 1023)] = v;
    else this.pal[a & 3 ? a & 31 : a & 15] = v & 63;
  }
  nmiOut() {                             // CPU 取樣中斷線的時間點比讀取匯流排晚一個 dot
    if (!(this.ctrl & 128)) return false;
    return this.dot === 1 && (this.sl === 241 || this.sl === 261) ? this.sl === 241 : this.vbl;
  }
  get busy() { return this.on && (this.sl < 240 || this.sl === 261); }
  bump() {
    if (this.busy) { this.incX(); this.incY(); } else this.v = (this.v + (this.ctrl & 4 ? 32 : 1)) & 0x7fff;
    if (this.nes.cart.usesA12) this.nes.cart.a12(this.v, this.clock);
  }
  regRead(r) {
    switch (r) {
      case 2: {
        this.bus = (this.vbl ? 128 : 0) | (this.hit ? 64 : 0) | (this.over ? 32 : 0) | (this.bus & 31);
        this.vbl = false; this.w = 0;
        if (this.sl === 241) {
          if (this.dot === 1) { this.noVbl = true; this.nes.cpu.nmiPend = false; }                      // 剛好早一點讀：這一格不會有 VBlank
          else if (this.dot < 4) this.nes.cpu.nmiPend = false;         // 剛好同時讀：NMI 被吃掉
        }
        break;
      }
      case 4: this.bus = this.busy && this.dot > 0 && this.dot < 65 ? 255 : this.oam[this.oamAddr]; break;
      case 7: {
        const a = this.v & 0x3fff;
        if (a >= 0x3f00) { this.bus = (this.bus & 0xc0) | (this.read(a) & (this.mask & 1 ? 0x30 : 0x3f)); this.buf = this.read(a - 0x1000); }
        else { this.bus = this.buf; this.buf = this.read(a); }
        this.bump();
      }
    }
    return this.bus;
  }
  regWrite(r, v) {
    this.bus = v;
    switch (r) {
      case 0: this.ctrl = v; this.t = (this.t & 0x73ff) | (v & 3) << 10; this.nes.cpu.nmiEdge(this.nmiOut()); if (!(v & 128) && this.sl === 241 && this.dot < 4) this.nes.cpu.nmiPend = false; break;
      case 1: this.mask = v; this.on = (v & 0x18) !== 0; break;
      case 3: this.oamAddr = v; break;
      case 4: if (!this.busy) { this.oam[this.oamAddr] = (this.oamAddr & 3) === 2 ? v & 0xe3 : v; this.oamAddr = (this.oamAddr + 1) & 255; } break;
      case 5:
        if (this.w) this.t = (this.t & 0x0c1f) | (v & 7) << 12 | (v & 0xf8) << 2;
        else { this.t = (this.t & 0x7fe0) | v >> 3; this.x = v & 7; }
        this.w ^= 1; break;
      case 6:
        if (this.w) { this.v = this.t = (this.t & 0x7f00) | v; if (this.nes.cart.usesA12) this.nes.cart.a12(this.v, this.clock); }
        else this.t = (this.t & 0xff) | (v & 63) << 8;
        this.w ^= 1; break;
      case 7: this.write(this.v, v); this.bump();
    }
  }
  incX() { if ((this.v & 31) === 31) this.v = (this.v & ~31) ^ 0x400; else this.v++; }
  incY() {
    if ((this.v & 0x7000) !== 0x7000) { this.v += 0x1000; return; }
    let v = this.v & 0x0fff, y = (v >> 5) & 31;
    if (y === 29) { y = 0; v ^= 0x800; } else y = (y + 1) & 31;
    this.v = (v & ~0x3e0) | y << 5;
  }
  evaluate() {                           // 找出下一條線上的 8 個精靈，含硬體溢位旗標的怪癖
    const h = this.ctrl & 32 ? 16 : 8, oam = this.oam, sl = this.sl;
    this.secN = 0; this.sec0 = false;
    if (sl >= 240) return;
    let i = 0;
    for (; i < 64 && this.secN < 8; i++) {
      const row = sl - oam[i * 4];
      if (row < 0 || row >= h) continue;
      if (i === 0) this.sec0 = true;
      for (let k = 0; k < 4; k++) this.sec[this.secN * 4 + k] = oam[i * 4 + k];
      this.secN++;
    }
    for (let m = 0; i < 64; i++) {
      const row = sl - oam[i * 4 + m];
      if (row >= 0 && row < h) { this.over = true; break; }
      m = (m + 1) & 3;
    }
  }
  spriteAddr(n) {
    const real = n < this.secN, tall = this.ctrl & 32;
    let tile = real ? this.sec[n * 4 + 1] : 255, row = real ? this.sl - this.sec[n * 4] : 0;
    if (real && this.sec[n * 4 + 2] & 128) row = (tall ? 15 : 7) - row;
    if (tall) return (tile & 1) << 12 | (tile & 254) << 4 | (row & 8) << 1 | (row & 7);
    return (this.ctrl & 8) << 9 | tile << 4 | (row & 7);
  }
  spriteFetch(d) {                       // d: 0～63，每個精靈 8 個 dot
    const n = d >> 3, step = d & 7;
    if (step === 0) this.read(0x2000 | (this.v & 0xfff));
    else if (step === 3) this.spLo = this.read(this.spriteAddr(n));
    else if (step === 6) {
      let hi = this.read(this.spriteAddr(n) | 8), lo = this.spLo;
      if (n >= this.secN) return;
      const attr = this.sec[n * 4 + 2], x = this.sec[n * 4 + 3], line = this.line;
      if (attr & 64) { lo = FLIP[lo]; hi = FLIP[hi]; }
      const base = 16 | (attr & 3) << 2 | (attr & 32) | (n === 0 && this.sec0 ? 64 : 0);
      for (let i = 0; i < 8 && x + i < 256; i++) {
        const c = (lo >> (7 - i) & 1) | (hi >> (7 - i) & 1) << 1;
        if (c && !line[x + i]) line[x + i] = base | c;
      }
    }
  }
  pixel(x) {
    const mask = this.mask, pal = this.pal;
    let c = 0;
    if (this.on) {
      let bg = 0;
      if (mask & 8 && (x > 7 || mask & 2)) {
        const s = 15 - this.x;
        bg = (this.sLo >> s & 1) | (this.sHi >> s & 1) << 1;
        if (bg) bg |= (this.aLo >> s & 1) << 2 | (this.aHi >> s & 1) << 3;
      }
      c = bg;
      const sp = this.line[x];
      if (sp && mask & 16 && (x > 7 || mask & 4)) {
        if (sp & 64 && bg && x < 255) this.hit = true;
        if (!bg || !(sp & 32)) c = sp & 31;
      }
    } else if ((this.v & 0x3f00) === 0x3f00) c = this.v & 3 ? this.v & 31 : this.v & 15;
    let p = pal[c];
    if (mask & 1) p &= 0x30;
    this.frame[this.sl << 8 | x] = COLORS[p | (mask & 0xe0) << 1];
  }
  step() {
    const dot = this.dot, sl = this.sl;
    this.clock++;
    if (sl < 240 || sl === 261) {
      if (dot > 0 && dot < 257 && sl < 240) this.pixel(dot - 1);
      if (this.on) {
        if ((dot > 0 && dot < 257) || (dot > 320 && dot < 337)) {
          this.sLo = this.sLo << 1 & 0xffff; this.sHi = this.sHi << 1 & 0xffff;
          this.aLo = this.aLo << 1 & 0xffff; this.aHi = this.aHi << 1 & 0xffff;
          const v = this.v;
          switch (dot & 7) {
            case 1: this.nt = this.read(0x2000 | (v & 0xfff)); break;
            case 3: this.at = this.read(0x23c0 | (v & 0xc00) | (v >> 4 & 0x38) | (v >> 2 & 7)) >> ((v >> 4 & 4) | (v & 2)) & 3; break;
            case 4: this.lo = this.read((this.ctrl & 16) << 8 | this.nt << 4 | v >> 12); break;
            case 7: this.hi = this.read((this.ctrl & 16) << 8 | this.nt << 4 | 8 | v >> 12); break;
            case 0:
              this.sLo |= this.lo; this.sHi |= this.hi;
              if (this.at & 1) this.aLo |= 255;
              if (this.at & 2) this.aHi |= 255;
              this.incX();
              if (dot === 256) this.incY();
          }
        } else if (dot > 256 && dot < 321) {
          if (dot === 257) { this.v = (this.v & 0x7be0) | (this.t & 0x41f); this.line.fill(0); this.evaluate(); this.oamAddr = 0; }
          this.spriteFetch(dot - 257);
          if (sl === 261 && dot > 279 && dot < 305) this.v = (this.v & 0x41f) | (this.t & 0x7be0);
        } else if (dot > 336) {
          if (dot & 1) this.read(0x2000 | (this.v & 0xfff));
          if (dot === 338 && sl === 261 && this.odd) this.dot++;       // 奇數格少一個 dot
        }
      } else if (dot === 257) this.line.fill(0);
      if (sl === 261 && dot === 1) this.vbl = this.hit = this.over = false;
    } else if (sl === 241 && dot === 1) {
      if (!this.noVbl) this.vbl = true;
      this.noVbl = false;
      this.frames++;
    }
    if (++this.dot > 340) {
      this.dot = 0;
      if (++this.sl > 261) { this.sl = 0; this.odd = !this.odd; }
    }
  }
}

/* ---------- APU ---------- */
const LEN = [10, 254, 20, 2, 40, 4, 80, 6, 160, 8, 60, 10, 14, 12, 26, 14, 12, 16, 24, 18, 48, 20, 96, 22, 192, 24, 72, 26, 16, 28, 32, 30];
const DUTY = [0b00000010, 0b00000110, 0b00011110, 0b11111001];
const NOISE = [4, 8, 16, 32, 64, 96, 128, 160, 202, 254, 380, 508, 762, 1016, 2034, 4068];
const DMC = [428, 380, 340, 320, 286, 254, 226, 214, 190, 160, 142, 128, 106, 84, 72, 54];
const MIX_P = new Float32Array(31).map((_, n) => n && 95.52 / (8128 / n + 100));
const MIX_T = new Float32Array(203).map((_, n) => n && 163.67 / (24329 / n + 100));

class Channel {                          // 方波、三角波、雜訊共用
  constructor(kind) {
    this.kind = kind;                    // 0/1 方波, 2 三角波, 3 雜訊
    this.on = false; this.len = 0; this.halt = false; this.period = 0; this.timer = 0; this.seq = 0; this.duty = 0;
    this.constVol = false; this.vol = 0; this.envStart = false; this.env = 0; this.envDiv = 0;
    this.swOn = false; this.swPer = 0; this.swNeg = false; this.swShift = 0; this.swLoad = false; this.swDiv = 0;
    this.lin = 0; this.linSet = 0; this.linLoad = false; this.mode = false; this.lfsr = 1; this.out = 0;
  }
  write(r, v) {
    const k = this.kind;
    if (r === 0) {
      this.halt = !!(v & (k === 2 ? 128 : 32));
      if (k === 2) this.linSet = v & 127; else { this.duty = v >> 6; this.constVol = !!(v & 16); this.vol = v & 15; }
    } else if (r === 1) { if (k < 2) { this.swOn = !!(v & 128); this.swPer = v >> 4 & 7; this.swNeg = !!(v & 8); this.swShift = v & 7; this.swLoad = true; } }
    else if (r === 2) { if (k === 3) { this.mode = !!(v & 128); this.period = NOISE[v & 15] - 1; } else this.period = (this.period & 0x700) | v; }
    else {
      if (k !== 3) this.period = (this.period & 255) | (v & 7) << 8;
      if (this.on) this.len = LEN[v >> 3];
      if (k === 2) this.linLoad = true; else { this.envStart = true; if (k < 2) this.seq = 0; }
    }
    this.level();
  }
  target() { const d = this.period >> this.swShift; return this.swNeg ? this.period - d - (this.kind === 0 ? 1 : 0) : this.period + d; }
  level() {
    if (this.kind === 2) { this.out = this.seq < 16 ? 15 - this.seq : this.seq - 16; return; }
    const v = this.len ? (this.constVol ? this.vol : this.env) : 0;
    if (this.kind === 3) this.out = this.lfsr & 1 ? 0 : v;
    else this.out = this.period < 8 || this.target() > 0x7ff || !(DUTY[this.duty] >> this.seq & 1) ? 0 : v;
  }
  tick() {
    if (this.timer > 0) { this.timer--; return; }
    this.timer = this.period;
    if (this.kind === 2) { if (this.len && this.lin && this.period > 1) this.seq = (this.seq + 1) & 31; }
    else if (this.kind === 3) this.lfsr = this.lfsr >> 1 | ((this.lfsr ^ this.lfsr >> (this.mode ? 6 : 1)) & 1) << 14;
    else this.seq = (this.seq + 1) & 7;
    this.level();
  }
  quarter() {
    if (this.kind === 2) {
      if (this.linLoad) this.lin = this.linSet; else if (this.lin) this.lin--;
      if (!this.halt) this.linLoad = false;
      return;
    }
    if (this.envStart) { this.envStart = false; this.env = 15; this.envDiv = this.vol; }
    else if (this.envDiv) this.envDiv--;
    else { this.envDiv = this.vol; if (this.env) this.env--; else if (this.halt) this.env = 15; }
    this.level();
  }
  half() {
    if (this.len && !this.halt) this.len--;
    if (this.kind < 2) {
      if (this.swDiv === 0 && this.swOn && this.swShift && this.period >= 8) { const t = this.target(); if (t <= 0x7ff) this.period = Math.max(0, t); }
      if (this.swDiv === 0 || this.swLoad) { this.swDiv = this.swPer; this.swLoad = false; } else this.swDiv--;
    }
    this.level();
  }
}

class APU {
  constructor(nes) {
    this.nes = nes;
    this.ch = [0, 1, 2, 3].map(k => new Channel(k));
    this.cycle = 0; this.pos = 0; this.five = false; this.inhibit = false; this.irq = false; this.resetIn = 0;
    this.dRate = DMC[0]; this.dTimer = 0; this.dLoop = false; this.dIrqOn = false; this.dIrq = false; this.dOut = 0;
    this.dAddr = 0xc000; this.dLen = 1; this.dCur = 0xc000; this.dLeft = 0; this.dBuf = -1; this.dSh = 0; this.dBits = 8; this.dMute = true;
    this.rate = 1789773 / 48000; this.acc = 0; this.sum = 0; this.num = 0; this.hp = 0; this.prev = 0; this.lp = 0;
    this.out = new Float32Array(8192); this.n = 0;
  }
  setRate(hz) { this.rate = 1789773 / hz; }
  write(a, v) {
    if (a < 0x4010) { this.ch[a >> 2 & 3].write(a & 3, v); return; }
    switch (a) {
      case 0x4010: this.dIrqOn = !!(v & 128); this.dLoop = !!(v & 64); this.dRate = DMC[v & 15]; if (!this.dIrqOn) this.dIrq = false; break;
      case 0x4011: this.dOut = v & 127; break;
      case 0x4012: this.dAddr = 0xc000 | v << 6; break;
      case 0x4013: this.dLen = v << 4 | 1; break;
      case 0x4015:
        for (let i = 0; i < 4; i++) { this.ch[i].on = !!(v >> i & 1); if (!this.ch[i].on) { this.ch[i].len = 0; this.ch[i].level(); } }
        this.dIrq = false;
        if (!(v & 16)) this.dLeft = 0;
        else if (!this.dLeft) { this.dCur = this.dAddr; this.dLeft = this.dLen; if (this.dBuf < 0) this.nes.cpu.dma = true; }
        break;
      case 0x4017:
        this.five = !!(v & 128); this.inhibit = !!(v & 64);
        if (this.inhibit) this.irq = false;
        this.resetIn = this.cycle & 1 ? 4 : 3;
    }
  }
  status() {
    let v = (this.irq ? 64 : 0) | (this.dIrq ? 128 : 0) | (this.dLeft ? 16 : 0);
    for (let i = 0; i < 4; i++) if (this.ch[i].len) v |= 1 << i;
    this.irq = false;
    return v;
  }
  dmcByte(b) {
    this.dBuf = b; this.dCur = this.dCur === 0xffff ? 0x8000 : this.dCur + 1;
    if (--this.dLeft === 0) { if (this.dLoop) { this.dCur = this.dAddr; this.dLeft = this.dLen; } else if (this.dIrqOn) this.dIrq = true; }
  }
  quarter() { for (const c of this.ch) c.quarter(); }
  half() { this.quarter(); for (const c of this.ch) c.half(); }
  tick() {
    const ch = this.ch;
    this.cycle++;
    if (this.resetIn && --this.resetIn === 0) { this.pos = 0; if (this.five) this.half(); }
    else {
      switch (++this.pos) {
        case 7457: case 22371: this.quarter(); break;
        case 14913: this.half(); break;
        case 29828: if (!this.five && !this.inhibit) this.irq = true; break;
        case 29829: if (!this.five) { this.half(); if (!this.inhibit) this.irq = true; } break;
        case 29830: if (!this.five) { this.pos = 0; if (!this.inhibit) this.irq = true; } break;
        case 37281: this.half(); break;
        case 37282: this.pos = 0;
      }
    }
    ch[2].tick(); ch[3].tick();
    if (this.cycle & 1) { ch[0].tick(); ch[1].tick(); }
    if (this.dTimer > 0) this.dTimer--;
    else {
      this.dTimer = this.dRate - 1;
      if (!this.dMute) { if (this.dSh & 1) { if (this.dOut < 126) this.dOut += 2; } else if (this.dOut > 1) this.dOut -= 2; }
      this.dSh >>= 1;
      if (--this.dBits === 0) {
        this.dBits = 8;
        if (this.dBuf < 0) this.dMute = true;
        else { this.dMute = false; this.dSh = this.dBuf; this.dBuf = -1; if (this.dLeft) this.nes.cpu.dma = true; }
      }
    }
    this.sum += MIX_P[ch[0].out + ch[1].out] + MIX_T[3 * ch[2].out + 2 * ch[3].out + this.dOut];
    this.num++;
    if (++this.acc >= this.rate) {
      this.acc -= this.rate;
      const s = this.sum / this.num;
      this.sum = this.num = 0;
      this.hp = 0.996 * (this.hp + s - this.prev); this.prev = s;      // 去直流
      this.lp += (this.hp - this.lp) * 0.75;
      if (this.n < this.out.length) this.out[this.n++] = this.lp;
    }
  }
}

/* ---------- CPU ---------- */
// 每一格是「指令.定址」，依 opcode 00～FF 排列
const OPS = `
BRK ORA.izx KIL SLO.izx NOP.zp ORA.zp ASL.zp SLO.zp PHP ORA.imm ASL.acc ANC.imm NOP.abs ORA.abs ASL.abs SLO.abs
BPL.rel ORA.izy KIL SLO.izy NOP.zpx ORA.zpx ASL.zpx SLO.zpx CLC ORA.aby NOP SLO.aby NOP.abx ORA.abx ASL.abx SLO.abx
JSR AND.izx KIL RLA.izx BIT.zp AND.zp ROL.zp RLA.zp PLP AND.imm ROL.acc ANC.imm BIT.abs AND.abs ROL.abs RLA.abs
BMI.rel AND.izy KIL RLA.izy NOP.zpx AND.zpx ROL.zpx RLA.zpx SEC AND.aby NOP RLA.aby NOP.abx AND.abx ROL.abx RLA.abx
RTI EOR.izx KIL SRE.izx NOP.zp EOR.zp LSR.zp SRE.zp PHA EOR.imm LSR.acc ALR.imm JMP.abs EOR.abs LSR.abs SRE.abs
BVC.rel EOR.izy KIL SRE.izy NOP.zpx EOR.zpx LSR.zpx SRE.zpx CLI EOR.aby NOP SRE.aby NOP.abx EOR.abx LSR.abx SRE.abx
RTS ADC.izx KIL RRA.izx NOP.zp ADC.zp ROR.zp RRA.zp PLA ADC.imm ROR.acc ARR.imm JMP.ind ADC.abs ROR.abs RRA.abs
BVS.rel ADC.izy KIL RRA.izy NOP.zpx ADC.zpx ROR.zpx RRA.zpx SEI ADC.aby NOP RRA.aby NOP.abx ADC.abx ROR.abx RRA.abx
NOP.imm STA.izx NOP.imm SAX.izx STY.zp STA.zp STX.zp SAX.zp DEY NOP.imm TXA XAA.imm STY.abs STA.abs STX.abs SAX.abs
BCC.rel STA.izy KIL AHX.izy STY.zpx STA.zpx STX.zpy SAX.zpy TYA STA.aby TXS TAS.aby SHY.abx STA.abx SHX.aby AHX.aby
LDY.imm LDA.izx LDX.imm LAX.izx LDY.zp LDA.zp LDX.zp LAX.zp TAY LDA.imm TAX LXA.imm LDY.abs LDA.abs LDX.abs LAX.abs
BCS.rel LDA.izy KIL LAX.izy LDY.zpx LDA.zpx LDX.zpy LAX.zpy CLV LDA.aby TSX LAS.aby LDY.abx LDA.abx LDX.aby LAX.aby
CPY.imm CMP.izx NOP.imm DCP.izx CPY.zp CMP.zp DEC.zp DCP.zp INY CMP.imm DEX AXS.imm CPY.abs CMP.abs DEC.abs DCP.abs
BNE.rel CMP.izy KIL DCP.izy NOP.zpx CMP.zpx DEC.zpx DCP.zpx CLD CMP.aby NOP DCP.aby NOP.abx CMP.abx DEC.abx DCP.abx
CPX.imm SBC.izx NOP.imm ISC.izx CPX.zp SBC.zp INC.zp ISC.zp INX SBC.imm NOP SBC.imm CPX.abs SBC.abs INC.abs ISC.abs
BEQ.rel SBC.izy KIL ISC.izy NOP.zpx SBC.zpx INC.zpx ISC.zpx SED SBC.aby NOP ISC.aby NOP.abx SBC.abx INC.abx ISC.abx`.trim().split(/\s+/);
const MODES = ['imp', 'acc', 'imm', 'zp', 'zpx', 'zpy', 'abs', 'abx', 'aby', 'izx', 'izy', 'rel', 'ind'];
const NAMES = [...new Set(OPS.map(o => o.split('.')[0]))];
const RMW = 'ASL LSR ROL ROR INC DEC SLO RLA SRE RRA DCP ISC'.split(' ');
const SLOW = RMW.concat('STA STX STY SAX AHX SHX SHY TAS'.split(' '));   // 索引定址一定多一次空讀
const OP = {}; NAMES.forEach((n, i) => { OP[n] = i; });
const opMode = new Uint8Array(256), opSlow = new Uint8Array(256), opFn = [];
const FN = {
  NOP(c, a, m) { if (m) c.rd(a); }, KIL(c) { c.pc = (c.pc - 1) & 0xffff; c.jam = true; },
  LDA(c, a) { c.nz(c.a = c.rd(a)); }, LDX(c, a) { c.nz(c.x = c.rd(a)); }, LDY(c, a) { c.nz(c.y = c.rd(a)); },
  STA(c, a) { c.wr(a, c.a); }, STX(c, a) { c.wr(a, c.x); }, STY(c, a) { c.wr(a, c.y); }, SAX(c, a) { c.wr(a, c.a & c.x); },
  LAX(c, a) { c.nz(c.a = c.x = c.rd(a)); }, LAS(c, a) { c.nz(c.a = c.x = c.s = c.rd(a) & c.s); },
  ORA(c, a) { c.nz(c.a |= c.rd(a)); }, AND(c, a) { c.nz(c.a &= c.rd(a)); }, EOR(c, a) { c.nz(c.a ^= c.rd(a)); },
  ADC(c, a) { c.adc(c.rd(a)); }, SBC(c, a) { c.adc(c.rd(a) ^ 255); },
  CMP(c, a) { c.cmp(c.a, c.rd(a)); }, CPX(c, a) { c.cmp(c.x, c.rd(a)); }, CPY(c, a) { c.cmp(c.y, c.rd(a)); },
  BIT(c, a) { const v = c.rd(a); c.n = v >> 7; c.v = v >> 6 & 1; c.z = v & c.a ? 0 : 1; },
  ASL(c, a, m) { if (m === 1) c.a = c.asl(c.a); else c.wr(a, c.asl(c.rmw(a))); },
  LSR(c, a, m) { if (m === 1) c.a = c.lsr(c.a); else c.wr(a, c.lsr(c.rmw(a))); },
  ROL(c, a, m) { if (m === 1) c.a = c.rol(c.a); else c.wr(a, c.rol(c.rmw(a))); },
  ROR(c, a, m) { if (m === 1) c.a = c.ror(c.a); else c.wr(a, c.ror(c.rmw(a))); },
  INC(c, a) { const v = (c.rmw(a) + 1) & 255; c.nz(v); c.wr(a, v); }, DEC(c, a) { const v = (c.rmw(a) - 1) & 255; c.nz(v); c.wr(a, v); },
  SLO(c, a) { const v = c.asl(c.rmw(a)); c.wr(a, v); c.nz(c.a |= v); }, RLA(c, a) { const v = c.rol(c.rmw(a)); c.wr(a, v); c.nz(c.a &= v); },
  SRE(c, a) { const v = c.lsr(c.rmw(a)); c.wr(a, v); c.nz(c.a ^= v); }, RRA(c, a) { const v = c.ror(c.rmw(a)); c.wr(a, v); c.adc(v); },
  DCP(c, a) { const v = (c.rmw(a) - 1) & 255; c.wr(a, v); c.cmp(c.a, v); }, ISC(c, a) { const v = (c.rmw(a) + 1) & 255; c.wr(a, v); c.adc(v ^ 255); },
  ANC(c, a) { c.nz(c.a &= c.rd(a)); c.c = c.n; }, ALR(c, a) { c.a = c.lsr(c.a & c.rd(a)); },
  ARR(c, a) { c.a = (c.a & c.rd(a)) >> 1 | c.c << 7; c.nz(c.a); c.c = c.a >> 6 & 1; c.v = c.c ^ (c.a >> 5 & 1); },
  XAA(c, a) { c.nz(c.a = (c.a | 0xee) & c.x & c.rd(a)); }, LXA(c, a) { c.nz(c.a = c.x = (c.a | 0xff) & c.rd(a)); },
  AXS(c, a) { const t = (c.a & c.x) - c.rd(a); c.c = t >= 0 ? 1 : 0; c.nz(c.x = t & 255); },
  SHY(c, a) { c.sh(a, c.y, c.x); }, SHX(c, a) { c.sh(a, c.x, c.y); }, AHX(c, a) { c.sh(a, c.a & c.x, c.y); }, TAS(c, a) { c.s = c.a & c.x; c.sh(a, c.s, c.y); },
  TAX(c) { c.nz(c.x = c.a); }, TAY(c) { c.nz(c.y = c.a); }, TXA(c) { c.nz(c.a = c.x); }, TYA(c) { c.nz(c.a = c.y); }, TSX(c) { c.nz(c.x = c.s); }, TXS(c) { c.s = c.x; },
  INX(c) { c.nz(c.x = (c.x + 1) & 255); }, INY(c) { c.nz(c.y = (c.y + 1) & 255); }, DEX(c) { c.nz(c.x = (c.x - 1) & 255); }, DEY(c) { c.nz(c.y = (c.y - 1) & 255); },
  CLC(c) { c.c = 0; }, SEC(c) { c.c = 1; }, CLI(c) { c.i = 0; }, SEI(c) { c.i = 1; }, CLV(c) { c.v = 0; }, CLD(c) { c.d = 0; }, SED(c) { c.d = 1; },
  BPL(c, a) { if (!c.n) c.jump(a); }, BMI(c, a) { if (c.n) c.jump(a); }, BVC(c, a) { if (!c.v) c.jump(a); }, BVS(c, a) { if (c.v) c.jump(a); },
  BCC(c, a) { if (!c.c) c.jump(a); }, BCS(c, a) { if (c.c) c.jump(a); }, BNE(c, a) { if (!c.z) c.jump(a); }, BEQ(c, a) { if (c.z) c.jump(a); },
  PHA(c) { c.push(c.a); }, PHP(c) { c.push(c.flags() | 0x30); },
  PLA(c) { c.rd(0x100 | c.s); c.nz(c.a = c.pop()); }, PLP(c) { c.rd(0x100 | c.s); c.setFlags(c.pop()); },
  JMP(c, a) { c.pc = a; },
  JSR(c) { const lo = c.rd(c.pc); c.pc = (c.pc + 1) & 0xffff; c.rd(0x100 | c.s); c.push(c.pc >> 8); c.push(c.pc & 255); c.pc = lo | c.rd(c.pc) << 8; },
  RTS(c) { c.rd(0x100 | c.s); const lo = c.pop(); c.pc = lo | c.pop() << 8; c.rd(c.pc); c.pc = (c.pc + 1) & 0xffff; },
  RTI(c) { c.rd(0x100 | c.s); c.setFlags(c.pop()); const lo = c.pop(); c.pc = lo | c.pop() << 8; },
  BRK(c) { c.pc = (c.pc + 1) & 0xffff; c.interrupt(0x30); },
};
OPS.forEach((o, i) => { const [n, m] = o.split('.'); opFn[i] = FN[n]; opMode[i] = MODES.indexOf(m || 'imp'); opSlow[i] = SLOW.includes(n) ? 1 : 0; });
const NO_DUMMY = new Set([0x20]);        // JSR 自己處理運算元

class CPU {
  constructor(nes) {
    this.nes = nes; this.ram = new Uint8Array(0x800);
    this.a = this.x = this.y = 0; this.s = 0xfd; this.pc = 0;
    this.n = this.v = this.d = this.z = this.c = 0; this.i = 1;
    this.cycles = 0; this.jam = false; this.dma = false; this.crossed = false;
    this.nmiLine = this.nmiPend = this.nmiPrev = this.irqNow = this.irqPrev = false;
  }
  tick() {
    const nes = this.nes, ppu = nes.ppu;
    this.cycles++;
    this.nmiPrev = this.nmiPend; this.irqPrev = this.irqNow;
    ppu.step(); ppu.step(); ppu.step();
    nes.apu.tick();
    const line = ppu.nmiOut();
    if (line !== this.nmiLine) this.nmiEdge(line);
    this.irqNow = !this.i && (nes.apu.irq || nes.apu.dIrq || nes.cart.irq);
  }
  nmiEdge(line) { if (line && !this.nmiLine) this.nmiPend = true; this.nmiLine = line; }
  rd(a) {
    if (this.dma) {                      // DMC 取樣會偷走幾個週期
      this.dma = false;
      const apu = this.nes.apu;
      if (apu.dLeft && apu.dBuf < 0) { this.tick(); this.tick(); this.tick(); apu.dmcByte(this.nes.cart.read(apu.dCur)); }
    }
    this.tick();
    if (a < 0x2000) return this.ram[a & 0x7ff];
    if (a >= 0x4020) return this.nes.cart.read(a);
    if (a < 0x4000) return this.nes.ppu.regRead(a & 7);
    if (a === 0x4015) return this.nes.apu.status();
    if (a === 0x4016 || a === 0x4017) return this.nes.pad(a & 1);
    return a >> 8;
  }
  wr(a, v) {
    this.tick();
    if (a < 0x2000) this.ram[a & 0x7ff] = v;
    else if (a >= 0x4020) this.nes.cart.cpuWrite(a, v, this.cycles);
    else if (a < 0x4000) this.nes.ppu.regWrite(a & 7, v);
    else if (a === 0x4014) {
      this.rd(this.pc);
      if (this.cycles & 1) this.rd(this.pc);
      for (let i = 0; i < 256; i++) this.wr(0x2004, this.rd(v << 8 | i));
    } else if (a === 0x4016) this.nes.strobe(v);
    else if (a < 0x4018) this.nes.apu.write(a, v);
  }
  rmw(a) { const v = this.rd(a); this.wr(a, v); return v; }
  push(v) { this.wr(0x100 | this.s, v); this.s = (this.s - 1) & 255; }
  pop() { this.s = (this.s + 1) & 255; return this.rd(0x100 | this.s); }
  nz(v) { this.n = v >> 7; this.z = v ? 0 : 1; }
  flags() { return this.n << 7 | this.v << 6 | 0x20 | this.d << 3 | this.i << 2 | this.z << 1 | this.c; }
  setFlags(p) { this.n = p >> 7; this.v = p >> 6 & 1; this.d = p >> 3 & 1; this.i = p >> 2 & 1; this.z = p >> 1 & 1; this.c = p & 1; }
  adc(v) { const t = this.a + v + this.c; this.v = (~(this.a ^ v) & (this.a ^ t)) >> 7 & 1; this.c = t >> 8; this.nz(this.a = t & 255); }
  cmp(r, v) { this.c = r >= v ? 1 : 0; this.nz((r - v) & 255); }
  asl(v) { this.c = v >> 7; v = v << 1 & 255; this.nz(v); return v; }
  lsr(v) { this.c = v & 1; v >>= 1; this.nz(v); return v; }
  rol(v) { const c = this.c; this.c = v >> 7; v = (v << 1 | c) & 255; this.nz(v); return v; }
  ror(v) { const c = this.c; this.c = v & 1; v = v >> 1 | c << 7; this.nz(v); return v; }
  sh(a, v, idx) { const base = ((a - idx) >> 8) + 1; v &= base; this.wr(this.crossed ? (a & 255) | v << 8 : a, v); }
  jump(a) {
    const irq = this.irqPrev, nmi = this.nmiPrev;
    this.rd(this.pc);
    if ((a ^ this.pc) & 0xff00) this.rd((this.pc & 0xff00) | (a & 255));
    else { this.irqPrev = irq; this.nmiPrev = nmi; }                  // 不跨頁的跳躍會延後中斷一個指令
    this.pc = a;
  }
  interrupt(bits) {
    this.push(this.pc >> 8); this.push(this.pc & 255);
    const nmi = this.nmiPend;
    if (nmi) this.nmiPend = false;
    this.push(this.flags() & 0xef | bits);
    this.i = 1;
    const vec = nmi ? 0xfffa : 0xfffe;
    this.pc = this.rd(vec); this.pc |= this.rd(vec + 1) << 8;
    this.nmiPrev = false; this.irqPrev = false;
  }
  index(base, i, slow) {
    const a = (base + i) & 0xffff;
    this.crossed = ((a ^ base) & 0xff00) !== 0;
    if (slow || this.crossed) this.rd((base & 0xff00) | (a & 255));
    return a;
  }
  next() { const v = this.rd(this.pc); this.pc = (this.pc + 1) & 0xffff; return v; }
  operand(op) {
    let b, lo;
    switch (opMode[op]) {
      case 0: case 1: if (!NO_DUMMY.has(op)) this.rd(this.pc); return 0;
      case 2: b = this.pc; this.pc = (b + 1) & 0xffff; return b;
      case 3: return this.next();
      case 4: b = this.next(); this.rd(b); return (b + this.x) & 255;
      case 5: b = this.next(); this.rd(b); return (b + this.y) & 255;
      case 6: lo = this.next(); return lo | this.next() << 8;
      case 7: lo = this.next(); return this.index(lo | this.next() << 8, this.x, opSlow[op]);
      case 8: lo = this.next(); return this.index(lo | this.next() << 8, this.y, opSlow[op]);
      case 9: b = this.next(); this.rd(b); b += this.x; lo = this.rd(b & 255); return lo | this.rd((b + 1) & 255) << 8;
      case 10: b = this.next(); lo = this.rd(b); return this.index(lo | this.rd((b + 1) & 255) << 8, this.y, opSlow[op]);
      case 11: b = this.next(); return (this.pc + (b << 24 >> 24)) & 0xffff;
      default: lo = this.next(); b = lo | this.next() << 8; lo = this.rd(b); return lo | this.rd((b & 0xff00) | ((b + 1) & 255)) << 8;
    }
  }
  step() {
    if (this.nmiPrev || this.irqPrev) { this.rd(this.pc); this.rd(this.pc); this.interrupt(0x20); return; }
    const op = this.next();
    const a = this.operand(op);
    opFn[op](this, a, opMode[op]);
  }
  reset() {
    this.s = 0xfd; this.i = 1; this.jam = false; this.nmiPend = this.nmiPrev = this.irqNow = this.irqPrev = false;
    for (let i = 0; i < 5; i++) this.tick();
    this.pc = this.rd(0xfffc); this.pc |= this.rd(0xfffd) << 8;
  }
}

/* ---------- 主機 ---------- */
const SKIP = new Set(['nes', 'rom', 'out', 'frame', 'rate']);
function pack(o) {
  const r = {};
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (SKIP.has(k) && typeof v !== 'number') continue;
    if (typeof v === 'number' || typeof v === 'boolean') r[k] = v;
    else if (ArrayBuffer.isView(v)) r[k] = v.slice();
  }
  return r;
}
function unpack(o, r) {
  for (const k of Object.keys(r)) {
    if (!(k in o) || k === 'rate') continue;
    if (ArrayBuffer.isView(o[k])) o[k].set(r[k]); else o[k] = r[k];
  }
}
class NES {
  constructor(bytes) { this.cart = insert(bytes); this.buttons = [0, 0]; this.power(); }
  power() {
    const rate = this.apu && this.apu.rate;
    this.shift = [0, 0]; this.latch = false;
    this.ppu = new PPU(this); this.apu = new APU(this); this.cpu = new CPU(this);
    if (rate) this.apu.rate = rate;
    this.cpu.reset();
  }
  reset() { this.apu.write(0x4015, 0); this.ppu.regWrite(0, 0); this.ppu.regWrite(1, 0); this.cpu.reset(); }
  strobe(v) { this.latch = !!(v & 1); if (this.latch) this.shift = this.buttons.slice(); }
  pad(p) {                               // 位元順序：A B Select Start 上 下 左 右
    if (this.latch) return 0x40 | (this.buttons[p] & 1);
    const b = this.shift[p] & 1;
    this.shift[p] = this.shift[p] >> 1 | 0x80;
    return 0x40 | b;
  }
  frame() {
    const f = this.ppu.frames, cpu = this.cpu;
    this.apu.n = 0;
    while (this.ppu.frames === f) cpu.step();
    return this.ppu.frame;
  }
  save() {
    return { v: 1, mapper: this.cart.id, cpu: pack(this.cpu), ppu: pack(this.ppu), apu: pack(this.apu), ch: this.apu.ch.map(pack), cart: pack(this.cart), shift: this.shift.slice(), latch: this.latch };
  }
  load(s) {
    if (!s || s.v !== 1 || s.mapper !== this.cart.id) throw new Error('這份存檔不屬於這個遊戲');
    unpack(this.cpu, s.cpu); unpack(this.ppu, s.ppu); unpack(this.apu, s.apu); s.ch.forEach((c, i) => unpack(this.apu.ch[i], c)); unpack(this.cart, s.cart);
    this.shift = s.shift.slice(); this.latch = s.latch;
  }
}
root.NES = NES;
root.NES_OPS = OPS;
if (typeof module !== 'undefined') module.exports = { NES, OPS };
})(typeof window !== 'undefined' ? window : globalThis);
