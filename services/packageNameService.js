import AppRequest from '../models/AppRequest.js';
import AppBuildJob from '../models/AppBuildJob.js';

const JAVA_RESERVED = new Set(['abstract','assert','boolean','break','byte','case','catch','char','class','const','continue','default','do','double','else','enum','extends','final','finally','float','for','goto','if','implements','import','instanceof','int','interface','long','native','new','package','private','protected','public','return','short','static','strictfp','super','switch','synchronized','this','throw','throws','transient','try','void','volatile','while','true','false','null','android','google']);

export const slugifyStoreName = (name) => {
    let s = String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!s) s = 'store';
    if (/^[0-9]/.test(s)) s = 'app' + s;
    if (JAVA_RESERVED.has(s)) s = s + 'app';
    return s.slice(0, 30);
};

/**
 * Package name = com.<store name>.app, e.g. "Mida Plus Data" -> com.midaplusdata.app
 * - Once a build has completed, the package name is locked (Google Play does not allow changing it).
 * - If another reseller already owns the same name, a number is appended.
 */
export const resolvePackageName = async (resellerId, storeName) => {
    const done = await AppBuildJob.findOne({ resellerId, status: 'completed' }).sort({ createdAt: -1 }).select('packageName');
    if (done?.packageName) return done.packageName;

    const base = slugifyStoreName(storeName);
    for (let i = 0; i < 50; i++) {
        const candidate = `com.${base}${i ? i + 1 : ''}.app`;
        const takenReq = await AppRequest.findOne({ 'packageIdentifiers.packageName': candidate, resellerId: { $ne: resellerId } }).select('_id');
        const takenJob = takenReq ? null : await AppBuildJob.findOne({ packageName: candidate, resellerId: { $ne: resellerId } }).select('_id');
        if (!takenReq && !takenJob) return candidate;
    }
    throw new Error('Could not find a free package name for this store name.');
};
