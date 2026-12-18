import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import AppSigningKey from '../models/AppSigningKey.js';

const execFileAsync = promisify(execFile);

export const KEYS_DIR = process.env.APP_KEYS_DIR || path.join(process.cwd(), 'app-keys');

const secret = () => {
    const s = process.env.APP_KEY_SECRET || process.env.JWT_SECRET;
    if (!s) throw new Error('APP_KEY_SECRET (or JWT_SECRET) must be set to protect app signing keys.');
    return crypto.scryptSync(s, 'app-signing-keys-v1', 32);
};

const encrypt = (plain) => {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', secret(), iv);
    const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return [iv, c.getAuthTag(), enc].map(b => b.toString('base64')).join('.');
};

const decrypt = (blob) => {
    const [iv, tag, enc] = blob.split('.').map(p => Buffer.from(p, 'base64'));
    const d = crypto.createDecipheriv('aes-256-gcm', secret(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
};

const safe = (s) => String(s || '').replace(/[^A-Za-z0-9 .\-]/g, '').trim() || 'App';

/**
 * Returns { storeFile, alias, password, sha256 } for the reseller, creating a
 * dedicated keystore the first time (so every reseller app has its own key).
 */
export const ensureSigningKey = async (resellerId, { appName, packageName }) => {
    const id = String(resellerId);
    if (!/^[0-9a-fA-F]{24}$/.test(id)) throw new Error('Invalid reseller id for signing key.');
    fs.mkdirSync(KEYS_DIR, { recursive: true, mode: 0o700 });
    const storeFile = path.join(KEYS_DIR, `${id}.jks`);

    const existing = await AppSigningKey.findOne({ resellerId: id }).select('+encryptedPassword');
    if (existing && fs.existsSync(storeFile)) {
        return { storeFile, alias: existing.alias, password: decrypt(existing.encryptedPassword), sha256: existing.sha256Fingerprint };
    }
    if (existing && !fs.existsSync(storeFile)) {
        throw new Error('Signing key record exists but keystore file is missing. Restore it from backup before building (a new key would break Play Store updates).');
    }

    const password = crypto.randomBytes(24).toString('base64url');
    const alias = 'upload';
    await execFileAsync('keytool', [
        '-genkeypair', '-keystore', storeFile, '-storetype', 'PKCS12',
        '-alias', alias, '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
        '-storepass', password, '-keypass', password,
        '-dname', `CN=${safe(appName)}, O=${safe(appName)}, C=NG`
    ], { timeout: 60000 });
    fs.chmodSync(storeFile, 0o600);

    let sha256 = '';
    try {
        const { stdout } = await execFileAsync('keytool', ['-list', '-v', '-keystore', storeFile, '-storepass', password, '-alias', alias], { timeout: 30000 });
        sha256 = (stdout.match(/SHA256:\s*([0-9A-F:]+)/i) || [])[1] || '';
    } catch { /* fingerprint is informational */ }

    await AppSigningKey.create({
        resellerId: id, alias, encryptedPassword: encrypt(password),
        sha256Fingerprint: sha256, createdForPackage: packageName
    });
    return { storeFile, alias, password, sha256 };
};
