// IDL-driven instruction encoder.
//
// The public IDL (`lib/idl/fair_core.json`, mirrored byte for byte from
// rocakere/fairbackers idl/fair_core.json) is the single source of truth for the
// discriminator, the argument order and the argument types. Nothing here is
// hand-written per instruction: adding an instruction to the program and
// re-publishing the IDL is enough for this encoder to cover it.
import idlJson from './idl/fair_core.json';

type IdlType =
  | string
  | { vec: IdlType }
  | { array: [IdlType, number] }
  | { option: IdlType }
  | { defined: { name: string } };

type IdlArg = { name: string; type: IdlType };
type IdlInstruction = { name: string; discriminator?: number[]; args: IdlArg[] };
type IdlTypeDef = { name: string; type: { kind: string; fields?: Array<{ name: string; type: IdlType }>; variants?: Array<{ name: string }> } };

const idl = idlJson as unknown as { instructions: IdlInstruction[]; types: IdlTypeDef[] };

function u32le(n: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n, 0);
  return b;
}

function typeDef(name: string): IdlTypeDef {
  const found = idl.types.find((t) => t.name === name);
  if (!found) throw new Error(`IDL 里没有类型 ${name}`);
  return found;
}

/**
 * Encode one argument. Supported: string, u8/u16/u32/u64, publicKey, bytes,
 * {array:[T,n]}, {vec:T}, {option:T}, and `defined` struct / enum (enum takes a
 * variant name or its index).
 */
function encodeValue(type: IdlType, value: unknown): Buffer {
  if (typeof type === 'string') {
    switch (type) {
      case 'string': {
        const body = Buffer.from(String(value ?? ''), 'utf8');
        return Buffer.concat([u32le(body.length), body]);
      }
      case 'u8':
        return Buffer.from([Number(value) & 0xff]);
      case 'u16': {
        const b = Buffer.alloc(2);
        b.writeUInt16LE(Number(value), 0);
        return b;
      }
      case 'u32': {
        const b = Buffer.alloc(4);
        b.writeUInt32LE(Number(value), 0);
        return b;
      }
      case 'u64': {
        const b = Buffer.alloc(8);
        b.writeBigUInt64LE(BigInt(String(value ?? 0)), 0);
        return b;
      }
      case 'publicKey':
      case 'pubkey': {
        const pk = value as { toBuffer(): Buffer };
        if (!pk || typeof pk.toBuffer !== 'function') throw new Error('期望 PublicKey');
        return pk.toBuffer();
      }
      case 'bytes': {
        const body = Buffer.from(value as Uint8Array);
        return Buffer.concat([u32le(body.length), body]);
      }
      case 'bool':
        return Buffer.from([value ? 1 : 0]);
      default:
        throw new Error(`IDL 类型 ${type} 暂不支持`);
    }
  }
  if ('array' in type) {
    const [inner, len] = type.array;
    if (inner === 'u8') {
      const out = Buffer.alloc(len);
      const src = Buffer.from((value as number[]) ?? []);
      src.subarray(0, len).copy(out);
      return out;
    }
    const parts: Buffer[] = [];
    const arr = (value as unknown[]) ?? [];
    if (arr.length !== len) throw new Error(`定长数组长度应为 ${len}`);
    for (const v of arr) parts.push(encodeValue(inner, v));
    return Buffer.concat(parts);
  }
  if ('vec' in type) {
    const arr = (value as unknown[]) ?? [];
    return Buffer.concat([u32le(arr.length), ...arr.map((v) => encodeValue(type.vec, v))]);
  }
  if ('option' in type) {
    if (value === null || value === undefined) return Buffer.from([0]);
    return Buffer.concat([Buffer.from([1]), encodeValue(type.option, value)]);
  }
  if ('defined' in type) {
    const def = typeDef(type.defined.name);
    if (def.type.kind === 'struct') {
      const fields = def.type.fields ?? [];
      const obj = (value as Record<string, unknown>) ?? {};
      return Buffer.concat(fields.map((f) => encodeValue(f.type, obj[f.name])));
    }
    if (def.type.kind === 'enum') {
      const variants = (def.type.variants ?? []).map((v) => v.name);
      const idx = typeof value === 'number' ? value : variants.indexOf(String(value));
      if (idx < 0) throw new Error(`${def.name} 没有枚举值 ${String(value)}`);
      return Buffer.from([idx]);
    }
    throw new Error(`IDL 类型 ${def.name} 的 kind=${def.type.kind} 暂不支持`);
  }
  throw new Error(`无法编码的参数类型：${JSON.stringify(type)}`);
}

export function idlInstruction(name: string) {
  const ix = idl.instructions.find((i) => i.name === name);
  if (!ix) throw new Error(`IDL 里没有指令 ${name}`);
  if (!ix.discriminator || ix.discriminator.length !== 8) throw new Error(`IDL 指令 ${name} 缺少 8 字节 discriminator`);
  return ix;
}

/** Data buffer for an instruction, discriminator included, encoded straight from the IDL. */
export function encodeInstruction(name: string, args: Record<string, unknown>): Uint8Array {
  const ix = idlInstruction(name);
  const parts: Uint8Array[] = [new Uint8Array(ix.discriminator as number[])];
  for (const arg of ix.args) {
    if (!(arg.name in args)) throw new Error(`指令 ${name} 缺少参数 ${arg.name}`);
    parts.push(encodeValue(arg.type, args[arg.name]));
  }
  return Buffer.concat(parts);
}

/** Account names in the exact order the IDL declares them. */
export function idlAccountNames(name: string): string[] {
  const ix = idlInstruction(name) as unknown as { accounts: Array<{ name: string }> };
  return ix.accounts.map((a) => a.name);
}