import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { PIN_ROLES, type PinRole } from '@app/shared';
import type { Config } from '../config';
import type { Db } from '../db';
import { HttpError } from '../lib/errors';
import { logger } from '../lib/logger';

const scryptAsync = promisify(scrypt) as (
  pin: string,
  salt: Buffer,
  len: number,
  options: ScryptParams,
) => Promise<Buffer>;
const KEY_LEN = 32;
const SALT_LEN = 16;

type ScryptParams = { N: number; r: number; p: number };

/** Node's defaults, still used to verify old 3-part hashes that did not store parameters. */
const LEGACY_PARAMS: ScryptParams = { N: 16384, r: 8, p: 1 };
const TEST_PARAMS: ScryptParams = { N: 1024, r: 8, p: 1 };
const HEX_BYTES = /^(?:[0-9a-f]{2})+$/;
const KEY_HEX = /^[0-9a-f]{64}$/;

type ParsedHash = { params: ScryptParams; salt: Buffer; expected: Buffer };

/** `scrypt$<N>$<r>$<p>$<salt hex>$<key hex>`, or legacy `scrypt$<salt hex>$<key hex>`. */
function parseHash(hash: string): ParsedHash | null {
  const parts = hash.split('$');
  if (parts[0] !== 'scrypt') return null;
  let params: ScryptParams;
  let saltHex: string | undefined;
  let keyHex: string | undefined;
  if (parts.length === 3) {
    params = LEGACY_PARAMS;
    [, saltHex, keyHex] = parts;
  } else if (parts.length === 6) {
    const n = parts[1] ?? '';
    const r = parts[2] ?? '';
    const p = parts[3] ?? '';
    if (!/^[1-9]\d*$/.test(n) || !/^[1-9]\d*$/.test(r) || !/^[1-9]\d*$/.test(p)) return null;
    params = { N: Number(n), r: Number(r), p: Number(p) };
    if (params.N > 1 << 20 || (params.N & (params.N - 1)) !== 0) return null;
    saltHex = parts[4];
    keyHex = parts[5];
  } else {
    return null;
  }
  if (!saltHex || !keyHex || !HEX_BYTES.test(saltHex) || !KEY_HEX.test(keyHex)) return null;
  return {
    params,
    salt: Buffer.from(saltHex, 'hex'),
    expected: Buffer.from(keyHex, 'hex'),
  };
}

/** Cheap parameters under Vitest; production hashes keep Node's defaults. */
export async function hashPin(pin: string): Promise<string> {
  const params = process.env.NODE_ENV === 'test' ? TEST_PARAMS : LEGACY_PARAMS;
  const salt = randomBytes(SALT_LEN);
  const key = await scryptAsync(pin, salt, KEY_LEN, params);
  return `scrypt$${params.N}$${params.r}$${params.p}$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPin(pin: string, hash: string): Promise<boolean> {
  const parsed = parseHash(hash);
  if (!parsed) return false;
  try {
    const actual = await scryptAsync(pin, parsed.salt, parsed.expected.length, parsed.params);
    return timingSafeEqual(actual, parsed.expected);
  } catch {
    return false;
  }
}

/** Which role a PIN belongs to (the PINs of the roles always differ), or null. */
export async function roleForPin(db: Db, pin: string): Promise<PinRole | null> {
  const hashes = await db.auth.pinHashes();
  for (const role of PIN_ROLES) {
    const hash = hashes[role];
    if (hash && (await verifyPin(pin, hash))) return role;
  }
  return null;
}

/** The non-archived member whose personal PIN is `pin`, or null. Tried after the role PINs. */
export async function memberForPin(db: Db, pin: string): Promise<string | null> {
  for (const { memberId, hash, archived } of await db.auth.memberPins())
    if (!archived && (await verifyPin(pin, hash))) return memberId;
  return null;
}

/** Who has a PIN: a role, or a team member. */
export type PinOwner = PinRole | 'member';

/**
 * Who other than `except` (a role, or `{ member }` id) already has `pin`, if anyone: the role PINs
 * and every member's PIN (archived included) must all differ.
 */
export async function pinTakenBy(
  db: Db,
  pin: string,
  except?: PinRole | { member: string },
): Promise<PinOwner | null> {
  const hashes = await db.auth.pinHashes();
  for (const role of PIN_ROLES) {
    const hash = hashes[role];
    if (role !== except && hash && (await verifyPin(pin, hash))) return role;
  }
  const skip = typeof except === 'object' ? except.member : undefined;
  for (const { memberId, hash } of await db.auth.memberPins())
    if (memberId !== skip && (await verifyPin(pin, hash))) return 'member';
  return null;
}

/** 400 naming who has the PIN (`details.pinTakenBy`). */
async function assertPinFree(db: Db, pin: string, except?: PinRole | { member: string }) {
  const other = await pinTakenBy(db, pin, except);
  if (other)
    throw HttpError.badRequest(
      other === 'member'
        ? 'This PIN is already a team member’s PIN'
        : `This PIN is already the ${other} PIN`,
      { pinTakenBy: other },
    );
}

let pinQueue: Promise<unknown> = Promise.resolve();

/**
 * Every PIN change goes through here: the free check, the hash and `write` run one at a time (one
 * server process owns the database), so two requests can't both take the same PIN.
 */
export function claimPin<T>(
  db: Db,
  pin: string,
  except: PinRole | { member: string } | undefined,
  write: (hash: string) => Promise<T>,
): Promise<T> {
  const run = pinQueue.then(async () => {
    await assertPinFree(db, pin, except);
    return write(await hashPin(pin));
  });
  pinQueue = run.catch(() => {});
  return run;
}

const DEFAULT_PINS: Record<PinRole, string> = {
  admin: '1234',
  housekeeper: '1111',
  reception: '0000',
};
/** `role:hash` → whether that hash is the role's default, so scrypt runs once per stored PIN. */
const isDefault = new Map<string, boolean>();

/** The roles whose PIN is still the built-in one, checked against the stored hashes. */
export async function defaultPinRoles(db: Db): Promise<PinRole[]> {
  const hashes = await db.auth.pinHashes();
  const roles: PinRole[] = [];
  for (const role of PIN_ROLES) {
    const hash = hashes[role];
    if (!hash) continue;
    const key = `${role}:${hash}`;
    const known = isDefault.get(key) ?? (await verifyPin(DEFAULT_PINS[role], hash));
    isDefault.set(key, known);
    if (known) roles.push(role);
  }
  return roles;
}

/** Tried in order when a role's PIN is already another role's (e.g. reception on an upgraded hotel). */
const SPARE_PINS = ['0000', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999'];

/**
 * Gives each role without a PIN one from ADMIN_PIN/HOUSEKEEPER_PIN/RECEPTION_PIN (or the default);
 * env PINs go first, so they win over another role's default. If a PIN is already another role's,
 * the first free spare PIN is used (and logged), so the PINs always differ; a spare is never the
 * default of a role still waiting for its PIN. Run after db.init().
 */
export async function seedPins(
  config: Pick<Config, 'ADMIN_PIN' | 'HOUSEKEEPER_PIN' | 'RECEPTION_PIN'>,
  db: Db,
) {
  const hashes = await db.auth.pinHashes();
  const fromEnv: Record<PinRole, string | undefined> = {
    admin: config.ADMIN_PIN,
    housekeeper: config.HOUSEKEEPER_PIN,
    reception: config.RECEPTION_PIN,
  };
  const missing = PIN_ROLES.filter((role) => !hashes[role]).sort(
    (a, b) => Number(!fromEnv[a]) - Number(!fromEnv[b]),
  );
  for (const [i, role] of missing.entries()) {
    let pin = fromEnv[role] ?? DEFAULT_PINS[role];
    const taken = await pinTakenBy(db, pin);
    if (taken) {
      const waiting = missing.slice(i + 1).map((r) => DEFAULT_PINS[r]);
      for (const spare of SPARE_PINS.filter((p) => !waiting.includes(p))) {
        if (!(await pinTakenBy(db, spare))) {
          pin = spare;
          break;
        }
      }
      logger.warn(
        `The ${role} PIN would be the same as the ${taken} PIN: it is ${pin}. Change it in Settings.`,
      );
    } else if (!fromEnv[role]) {
      logger.warn(
        `${role.toUpperCase()}_PIN is not set: the ${role} PIN is ${pin}. Change it in Settings.`,
      );
    }
    await db.auth.setPinHash(role, await hashPin(pin));
  }
}
