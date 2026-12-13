const PROTOCOL_KEYS = `t id a m outs fl fx b ts mt v mv nb dz k p q o wd y u add s out cry ko sw l r e x z op n at to ok why national uid level name party box money region base progress pc sc item rev items bag text c potion place flags wild moves by from upload points mon look d i fought f exp kind field error stone user species seed absent on hp mons log char caught stored win state shiny team slot price reason side shades how home egg ms length stage nick ends w size finish title max list ledger lead grades act status round diffs tid research names key friendship seen now min train steps ref give gender data format face care tower tier tag quest poly pcBoxes take nature mode factions cup count badges what teams starts pokeBall best stock start stamps rows reward mart legend left fee example delta coins bank role market hello width types slots mine master league g final daycare style spent site rare gone floor done dex rules purse pcItems own note mission lines diff backstory won until unit stop since rest rareCandy ot of move lo label hi gym gear detail crystal card cap blurb ball who wager step statusT snacks shape savedAt quests pokeSnack places off model mettle inherit height h grid granted depth days cost beat world top talk starter rocket rec perks npcs mult lv kit held heights gain facts faction entrants code`.split(` `);

const SAME = 224;
const OBJECT_DIFF = 225;
const ARRAY_DELTA = 226;
const ARRAY_DIFF = 227;
const NUMBER_HUNDREDTH = 228;
const NUMBER_DELTA = 229;
const KEYED = 230;
const ARRAY_ZIGZAG = 231;
const UNKNOWN_KEY = 255;

export function createWireMemory() {
  return { keyed: new Map() };
}

export function decodeWireMessage(raw, memory = createWireMemory()) {
  if (!Buffer.isBuffer(raw) && !(raw instanceof Uint8Array)) return null;
  const input = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
  if (input.length > 4 && input[0] === 0) {
    // Binary protocol v1. The leading byte check is intentionally only a guard;
    // the real framing is validated by the decoder below.
  }

  let pos = 0;
  const byte = () => {
    if (pos >= input.length) throw new Error("wire: short");
    return input[pos++];
  };
  const varint = () => {
    let value = 0;
    let multiplier = 1;
    for (let index = 0; index < 8; index++) {
      const next = byte();
      value += (next & 127) * multiplier;
      if (next < 128) return value;
      multiplier *= 128;
    }
    throw new Error("wire: varint");
  };
  const zigzag = () => {
    const value = varint();
    return value % 2 ? -(value + 1) / 2 : value / 2;
  };
  const count = (length) => {
    if (length > input.length - pos) throw new Error("wire: length");
  };
  const text = (length) => {
    count(length);
    const end = pos + length;
    const value = input.subarray(pos, end).toString("utf8");
    pos = end;
    return value;
  };
  const key = () => {
    const tag = byte();
    if (tag !== UNKNOWN_KEY) {
      const value = PROTOCOL_KEYS[tag];
      if (value === undefined) throw new Error("wire: key");
      return value;
    }
    return text(varint());
  };
  const array = (length, depth) => {
    const value = new Array(length);
    for (let index = 0; index < length; index++) value[index] = read(depth + 1);
    return value;
  };
  const object = (length, depth) => {
    const value = {};
    for (let index = 0; index < length; index++) {
      const name = key();
      const item = read(depth + 1);
      if (name === "__proto__") Object.defineProperty(value, name, { value: item, enumerable: true, writable: true });
      else value[name] = item;
    }
    return value;
  };
  const diffObject = (base, depth) => {
    if (!base || typeof base !== "object" || Array.isArray(base)) throw new Error("wire: base");
    const value = { ...base };
    for (let remaining = varint(); remaining > 0; remaining--) {
      const name = key();
      const item = readDiff(Object.prototype.hasOwnProperty.call(base, name) ? base[name] : undefined, depth + 1);
      if (name === "__proto__") Object.defineProperty(value, name, { value: item, enumerable: true, writable: true });
      else value[name] = item;
    }
    for (let remaining = varint(); remaining > 0; remaining--) delete value[key()];
    return value;
  };
  const readDiff = (base, depth) => {
    if (depth > 64) throw new Error("wire: too deep");
    const tag = input[pos];
    if (tag === undefined || tag < SAME || tag > ARRAY_ZIGZAG || tag === KEYED) return read(depth + 1);
    pos++;
    if (base === undefined) throw new Error("wire: difference from nothing");
    if (tag === SAME) return base;
    if (tag === NUMBER_DELTA) {
      if (typeof base !== "number") throw new Error("wire: base");
      return base + zigzag();
    }
    if (tag === NUMBER_HUNDREDTH) {
      if (typeof base !== "number") throw new Error("wire: base");
      return (Math.round(base * 100) + zigzag()) / 100;
    }
    if (tag === ARRAY_DELTA || tag === ARRAY_ZIGZAG) {
      if (!Array.isArray(base)) throw new Error("wire: base");
      let mask = varint();
      const value = base.slice();
      for (let index = 0; index < value.length && mask > 0; index++, mask = Math.floor(mask / 2)) {
        if (mask % 2 === 0) continue;
        if (typeof value[index] !== "number") throw new Error("wire: base");
        value[index] = tag === ARRAY_ZIGZAG
          ? value[index] + zigzag()
          : (Math.round(value[index] * 100) + zigzag()) / 100;
      }
      return value;
    }
    if (tag === ARRAY_DIFF) {
      if (!Array.isArray(base)) throw new Error("wire: base");
      return base.map((item) => readDiff(item, depth + 1));
    }
    if (tag === OBJECT_DIFF) return diffObject(base, depth);
    return read(depth + 1);
  };
  const keyed = (depth) => {
    const index = varint();
    const base = memory.keyed.get(index);
    const result = readDiff(base, depth);
    memory.keyed.set(index, result);
    return result;
  };
  function read(depth = 0) {
    if (depth > 64) throw new Error("wire: too deep");
    const tag = byte();
    if (tag < 128) return tag;
    if (tag >= 240) return tag - 256;
    if (tag === KEYED) return keyed(depth);
    if (tag < 160) return array(tag & 31, depth);
    if (tag < 192) return text(tag & 31);
    if (tag < 208) return object(tag & 15, depth);
    switch (tag) {
      case 208: return null;
      case 209: return false;
      case 210: return true;
      case 212: return zigzag();
      case 214: return zigzag() / 100;
      case 215: {
        count(4);
        const value = input.readFloatBE(pos);
        pos += 4;
        return value;
      }
      case 216: {
        count(8);
        const value = input.readDoubleBE(pos);
        pos += 8;
        return value;
      }
      case 217: return array(varint(), depth);
      case 218: return text(varint());
      case 219: return object(varint(), depth);
      default: throw new Error("wire: tag");
    }
  }

  try {
    const message = read();
    if (pos !== input.length) throw new Error("wire: trailing");
    return message;
  } catch {
    return null;
  }
}
