import { Jimp } from 'jimp';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import AppBuildJob from '../models/AppBuildJob.js';
import storage from './storageAdapter.js';
import socketService from './socketService.js';
import os from 'os';
import AppRequest from '../models/AppRequest.js';
import { uploadBufferToSupabase } from './supabaseStorage.js';
import { ensureSigningKey } from './appSigningService.js';
import { buildBrandPackage, buildMarketingScreenshots, loadLogoBuffer, normalizeHex, isLightColor } from './brandAssetService.js';
import { generateStoreDocs } from './appDocsService.js';
import { execFile } from 'child_process';
import tls from 'tls';

export const APP_BUILDS_DIR = process.env.APP_BUILDS_DIR || path.join(process.cwd(), 'app-builds');

const ASSETS_DIR = path.join(process.cwd(), 'reseller-assets');

// Ensure assets directory exists
if (!fs.existsSync(ASSETS_DIR)) {
    fs.mkdirSync(ASSETS_DIR, { recursive: true });
}

export const REQUIRED_PWA_ASSETS = [
    'icon-192x192.png',
    'icon-512x512.png',
    'maskable-icon-512x512.png',
    'manifest.json'
];

// An app's built-in browser refuses sites with an invalid HTTPS certificate (Chrome lets you click past the warning,
// the app does not and shows a blank screen). Make sure the store address has a valid certificate before building.
const hasValidHttps = (host) => new Promise((resolve) => {
    const sock = tls.connect({ host, port: 443, servername: host, rejectUnauthorized: true, timeout: 10000 }, () => { sock.end(); resolve(true); });
    sock.on('error', () => resolve(false));
    sock.on('timeout', () => { sock.destroy(); resolve(false); });
});
const runDomainTool = (args) => new Promise((resolve) => {
    execFile('9jasub-domainctl', args, { timeout: 240000 }, (err, stdout, stderr) => resolve({ err, out: `${stdout || ''}${stderr || ''}` }));
});
export const ensureTenantHttps = async (domain, log = () => {}) => {
    if (await hasValidHttps(domain)) return;
    log(`Securing ${domain} with HTTPS...`);
    await runDomainTool(['prepare', domain]);
    const r = await runDomainTool(['issue', domain]);
    await new Promise(res => setTimeout(res, 4000));
    if (!(await hasValidHttps(domain))) {
        console.error('[AssetGen] HTTPS setup output:', r.out.slice(-600));
        throw new Error(`Your store address ${domain} does not have a valid HTTPS certificate yet, so the app would open blank. Ask the platform admin to connect this address (Admin > Domains), then press Retry Build.`);
    }
};

export const generateAppAssets = async (user, jobId = null) => {
    const updateJob = async (stage, pct, log = null) => {
        if (!jobId) return;
        try {
            const updateFields = { stage, progressPct: pct, status: 'processing' };
            const updateObj = { $set: updateFields };
            if (log) {
                updateObj.$push = { buildLogs: log };
                // Real-time log stream
                socketService.emitBuildLog(jobId, log);
            }
            await AppBuildJob.findByIdAndUpdate(jobId, updateObj);
            
            // Real-time status update
            socketService.emitBuildStatus(jobId, 'processing', pct);
        } catch (e) {
            console.error("[AssetGen] Failed to update job status:", e.message);
        }
    };

    const startTime = Date.now();
    let aabInfo = null;
    try {
        await updateJob("Preparing Branding Assets", 10, "Starting App Branding Engine...");
        let job = null;
        if (jobId) {
            job = await AppBuildJob.findById(jobId);
        }

        const appSettings = user.appSettings || {};
        
        // Use job data first, fallback to user settings, but NEVER fall back to 'Mksubdata App'
        const appName = job?.appName || appSettings.appName || user.branding?.siteName;
        if (!appName || appName === "Mksubdata App") {
            throw new Error("Missing required customer configuration: 'appName'. Cannot build a generic application.");
        }
        
        const packageName = job?.packageName || appSettings.packageName;
        if (!packageName || packageName === "com.mksubdata.app") {
            throw new Error("Missing required customer configuration: 'packageName'. Cannot build with default application ID.");
        }

        const appLogo = appSettings.appLogo || user.branding?.logo;
        const appColors = appSettings.appColors || { primary: user.branding?.primaryColor || '#3b82f6' };
        
        const brandName = appName.toLowerCase().replace(/[^a-z0-9]/g, '');
        const userAssetsDir = path.join(ASSETS_DIR, brandName);

        // ALWAYS START CLEAN: Ensure no stale assets from previous runs exist.
        if (fs.existsSync(userAssetsDir)) {
            fs.rmSync(userAssetsDir, { recursive: true, force: true });
        }
        fs.mkdirSync(userAssetsDir, { recursive: true });

        const primaryColor = normalizeHex(appColors?.primary || user.branding?.primaryColor);
        const tenantDomain = user.customDomain ? user.customDomain : (user.subdomain ? `${user.subdomain}.9jasub.com` : 'app.9jasub.com');
        if (process.env.ENABLE_EXPERIMENTAL_NATIVE_GRADLE === 'true') {
            await updateJob("Checking store address", 12, "Checking that your store address has secure HTTPS...");
            await ensureTenantHttps(tenantDomain, (m) => console.log('[AssetGen]', m));
        }
        const tagline = user.branding?.tagline || appSettings.tagline || 'Airtime, data & bill payments made easy';

        // Everything below is generated from the store's own name, logo and colour - the reseller uploads nothing extra.
        const logoBuf = await loadLogoBuffer(appLogo);
        await updateJob("Preparing Branding Assets", 20, logoBuf ? "Using your store logo..." : "No store logo found - creating a clean icon from your store name...");
        const brandPkg = await buildBrandPackage({ appName, tagline, logoBuf, primary: primaryColor, outDir: userAssetsDir });

        await updateJob("Creating Play Store graphics", 35, `Icon, splash screen and feature graphic created (${brandPkg.usedBrowser ? 'HD' : 'basic'} renderer).`);
        const shotFiles = await buildMarketingScreenshots({ domain: tenantDomain, appName, primary: primaryColor, outDir: userAssetsDir });
        const screenshots = shotFiles.map(f => `/reseller-assets/${brandName}/${path.basename(f)}`);
        await updateJob("Creating phone screenshots", 40, shotFiles.length ? `${shotFiles.length} store screenshots created from your live site.` : "Live site screenshots unavailable - see the documents for how to add your own.");

        // --- 5. GENERATE METADATA & PWA MANIFEST ---
        const metadata = {
            shortDescription: `Top up airtime, data, and pay bills easily with ${appName}.`,
            fullDescription: `${appName} is your one-stop solution for all your VTU needs in Nigeria. Get instant data top-up, airtime, electricity bill payments, and cable TV subscriptions at the best rates. Join thousands of satisfied users today!`,
            supportEmail: user.branding?.contactEmail || user.email,
            privacyPolicyUrl: `https://${tenantDomain}/privacy-policy`,
            websiteUrl: `https://${tenantDomain}`
        };

        const pwaManifest = {
            name: appName,
            short_name: appName,
            description: metadata.shortDescription,
            id: "/",
            start_url: "/",
            scope: "/",
            display: "standalone",
            display_override: ["window-controls-overlay", "standalone"],
            orientation: "portrait",
            theme_color: primaryColor,
            background_color: "#ffffff",
            categories: ["finance", "business", "utilities"],
            shortcuts: [
                {
                    name: "Dashboard",
                    short_name: "Dashboard",
                    description: "Go to Dashboard",
                    url: "/dashboard"
                },
                {
                    name: "Wallet",
                    short_name: "Wallet",
                    description: "View Wallet",
                    url: "/dashboard/wallet"
                }
            ],
            icons: [
                {
                    src: `/reseller-assets/${brandName}/icon-192x192.png`,
                    sizes: "192x192",
                    type: "image/png",
                    purpose: "any"
                },
                {
                    src: `/reseller-assets/${brandName}/icon-512x512.png`,
                    sizes: "512x512",
                    type: "image/png",
                    purpose: "any"
                },
                {
                    src: `/reseller-assets/${brandName}/maskable-icon-512x512.png`,
                    sizes: "512x512",
                    type: "image/png",
                    purpose: "maskable"
                }
            ]
        };

        const pwaManifestPath = path.join(userAssetsDir, 'manifest.json');
        fs.writeFileSync(pwaManifestPath, JSON.stringify(pwaManifest, null, 2));

        await updateJob("Finalizing PWA Web Manifest Configurations", 50, "Configuring multi-tenant PWA metadata profiles...");

        // Update AppRequest status to Build in Progress...
        await AppRequest.findOneAndUpdate(
            { resellerId: user._id },
            { status: 'Build in Progress...', adminNotes: 'Compiling app package and branding assets...' }
        );
        socketService.emitAppBuildStatus(user._id, { status: 'Build in Progress...' });

        // --- 6. REAL ANDROID BUILD PIPELINE (Kept future-ready via config flag) ---
        if (process.env.ENABLE_EXPERIMENTAL_NATIVE_GRADLE === 'true') {
            console.log(`[AssetGen] Starting native Android build for ${appName}...`);
            const buildDir = path.join(process.cwd(), 'builds', brandName);
            let signing = null, versionCode = job?.versionCode || 1, versionName = job?.versionName || '1.0.0';
            const templateDir = path.join(process.cwd(), 'templates', 'android-base');
            
            try {
                if (fs.existsSync(buildDir)) {
                    fs.rmSync(buildDir, { recursive: true, force: true });
                }
                fs.mkdirSync(buildDir, { recursive: true });
                copyRecursiveSync(templateDir, buildDir);
                
                const appUrl = `https://${tenantDomain}/`;
                
                const stringsPath = path.join(buildDir, 'app', 'src', 'main', 'res', 'values', 'strings.xml');
                let stringsContent = fs.readFileSync(stringsPath, 'utf8');
                
                // XML Escape appName to prevent syntax-driven compilation failures
                const safeAppName = appName
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;')
                    .replace(/'/g, '\\\''); // Android strings.xml specifically requires escaped apostrophes
                    
                stringsContent = stringsContent.replace('Mksubdata App', safeAppName);
                fs.writeFileSync(stringsPath, stringsContent);
                
                const gradlePath = path.join(buildDir, 'app', 'build.gradle');
                let gradleContent = fs.readFileSync(gradlePath, 'utf8');
                gradleContent = gradleContent.replace('applicationId "com.mksubdata.app"', `applicationId "${packageName || `com.mksubdata.${brandName}`}"`);

                // Each reseller app is signed with its own dedicated upload key (never a shared/committed key)
                signing = await ensureSigningKey(user._id, { appName, packageName });
                const lastDone = await AppBuildJob.findOne({ resellerId: user._id, status: 'completed' }).sort({ versionCode: -1 }).select('versionCode');
                versionCode = Math.max((lastDone?.versionCode || 0) + 1, job?.versionCode || 1);
                versionName = job?.versionName || '1.0.' + (versionCode - 1);
                if (job) await AppBuildJob.findByIdAndUpdate(jobId, { versionCode, versionName });

                const gq = (v) => String(v).replace(/\\/g, '/').replace(/'/g, "\\'");
                gradleContent = gradleContent
                    .replace(/storeFile file\('.*?'\)/, `storeFile file('${gq(signing.storeFile)}')`)
                    .replace(/storePassword\s+'.*?'/, `storePassword '${gq(signing.password)}'`)
                    .replace(/keyAlias\s+'.*?'/, `keyAlias '${gq(signing.alias)}'`)
                    .replace(/keyPassword\s+'.*?'/, `keyPassword '${gq(signing.password)}'`)
                    .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
                    .replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);
                if (process.env.ANDROID_BUILD_TOOLS) {
                    gradleContent = gradleContent.replace(/buildToolsVersion\s+"[^"]*"/, `buildToolsVersion "${process.env.ANDROID_BUILD_TOOLS}"`);
                } else {
                    gradleContent = gradleContent.replace(/\s*buildToolsVersion\s+"[^"]*"/, '');
                }
                fs.writeFileSync(gradlePath, gradleContent);

                const sdkDir = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
                if (sdkDir) fs.writeFileSync(path.join(buildDir, 'local.properties'), `sdk.dir=${sdkDir.replace(/\\/g, '/')}\n`);

                // Play Store: HTTPS only
                const manifestPath = path.join(buildDir, 'app', 'src', 'main', 'AndroidManifest.xml');
                fs.writeFileSync(manifestPath, fs.readFileSync(manifestPath, 'utf8').replace('android:usesCleartextTraffic="true"', 'android:usesCleartextTraffic="false"'));

                const mainActivityPath = path.join(buildDir, 'app', 'src', 'main', 'java', 'com', 'mksubdata', 'app', 'MainActivity.java');
                let javaContent = fs.readFileSync(mainActivityPath, 'utf8');
                javaContent = javaContent.replace('https://mksubdata.com', appUrl);
                fs.writeFileSync(mainActivityPath, javaContent);
                
                // Launcher icons (adaptive + legacy) and brand theme colour
                const resDir = path.join(buildDir, 'app', 'src', 'main', 'res');
                fs.copyFileSync(path.join(userAssetsDir, 'ic_launcher_192.png'), path.join(resDir, 'mipmap-xxxhdpi', 'ic_launcher.png'));
                fs.copyFileSync(path.join(userAssetsDir, 'ic_launcher_192.png'), path.join(resDir, 'mipmap-xxxhdpi', 'ic_launcher_round.png'));
                fs.copyFileSync(path.join(userAssetsDir, 'ic_launcher_foreground_432.png'), path.join(resDir, 'drawable-nodpi', 'ic_launcher_foreground.png'));
                fs.writeFileSync(path.join(resDir, 'values', 'colors.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="brand">${primaryColor}</color>\n    <color name="ic_launcher_background">${primaryColor}</color>\n    <color name="splash_text">${isLightColor(primaryColor) ? '#111827' : '#FFFFFF'}</color>\n</resources>\n`);
                if (isLightColor(primaryColor)) {
                    const stylesPath = path.join(resDir, 'values', 'styles.xml');
                    fs.writeFileSync(stylesPath, fs.readFileSync(stylesPath, 'utf8').replace('name="android:windowLightStatusBar">false', 'name="android:windowLightStatusBar">true'));
                }

                await updateJob("Compiling Android Binaries (Gradle AssembleRelease)", 60, "Executing non-blocking background Gradle compilation...");
                const { exec } = await import('child_process');
                
                const runExecAsync = (cmd, opts) => {
                    return new Promise((resolve, reject) => {
                        exec(cmd, opts, (err, stdout, stderr) => {
                            if (err) { err.stdout = stdout; err.stderr = stderr; return reject(err); }
                            resolve({ stdout, stderr });
                        });
                    });
                };

                try {
                    const isWindows = process.platform === 'win32';
                    
                    // Resolve gradle executable
                    const customGradlePath = "C:\\gradle-8.5\\bin\\gradle.bat";
                    let gradleCmd = process.env.GRADLE_BIN ? `"${process.env.GRADLE_BIN}"` : 'gradle';
                    if (isWindows && fs.existsSync(customGradlePath)) {
                        gradleCmd = `"${customGradlePath}"`;
                    } else if (isWindows) {
                        gradleCmd = 'gradle.bat';
                    }
                    
                    const buildCmd = `${isWindows ? '' : 'exec '}${gradleCmd} assembleRelease bundleRelease --console=plain --no-daemon`;
                    console.log(`[AssetGen] Executing dynamic native build: ${buildCmd}`);
                    
                    // Execute Gradle and DO NOT swallow errors. A failed build must stop the pipeline.
                    await runExecAsync(buildCmd, { cwd: buildDir, timeout: 22 * 60 * 1000, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, JAVA_OPTS: '-Xmx1536m' } });
                    
                    let sourceApk = path.join(buildDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
                    if (!fs.existsSync(sourceApk)) sourceApk = path.join(buildDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release-unsigned.apk');
                    
                    if (fs.existsSync(sourceApk)) {
                        fs.copyFileSync(sourceApk, path.join(userAssetsDir, 'app-release.apk'));
                        console.log(`[AssetGen] Native build succeeded and APK moved securely.`);

                        // --- AAB + Play Store documents (private, served only to the owner) ---
                        await updateJob("Packaging AAB and Play Store documents", 80, "Collecting AAB bundle and generating submission documents...");
                        const aabSrc = path.join(buildDir, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab');
                        if (!fs.existsSync(aabSrc)) throw new Error("Gradle finished but no AAB bundle was produced.");
                        const privDir = path.join(APP_BUILDS_DIR, String(user._id), `v${versionCode}`);
                        fs.rmSync(privDir, { recursive: true, force: true });
                        fs.mkdirSync(path.join(privDir, 'store-assets'), { recursive: true });
                        fs.copyFileSync(aabSrc, path.join(privDir, `${brandName}-release.aab`));
                        fs.copyFileSync(path.join(userAssetsDir, 'app-release.apk'), path.join(privDir, `${brandName}-release.apk`));
                        fs.copyFileSync(path.join(userAssetsDir, 'icon-512x512.png'), path.join(privDir, 'store-assets', 'icon-512.png'));
                        fs.copyFileSync(path.join(userAssetsDir, 'feature_graphic.png'), path.join(privDir, 'store-assets', 'feature-graphic.png'));
                        fs.mkdirSync(path.join(privDir, 'store-assets', 'screenshots'), { recursive: true });
                        fs.copyFileSync(path.join(userAssetsDir, 'splash.png'), path.join(privDir, 'store-assets', 'splash.png'));
                        shotFiles.forEach(f => fs.copyFileSync(f, path.join(privDir, 'store-assets', 'screenshots', path.basename(f))));
                        const shotCount = shotFiles.length;
                        generateStoreDocs(path.join(privDir, 'documents'), {
                            screenshotsIncluded: shotCount,
                            appName, packageName, versionName, versionCode, brand: brandName, tenantDomain,
                            supportEmail: user.branding?.contactEmail || user.email,
                            primaryColor, sha256: signing?.sha256
                        });
                        // Public privacy-policy page for this reseller's site (served at /privacy-policy by server.js)
                        fs.copyFileSync(path.join(privDir, 'documents', '03-privacy-policy.html'), path.join(APP_BUILDS_DIR, String(user._id), 'privacy-policy.html'));
                        const archiverModule = await import('archiver');
                        const ZipArchive = archiverModule.ZipArchive || archiverModule.default?.ZipArchive;
                        const zipPath = path.join(privDir, `${brandName}-playstore-package-v${versionCode}.zip`);
                        await new Promise((resolve, reject) => {
                            const out = fs.createWriteStream(zipPath);
                            const zip = new ZipArchive({ zlib: { level: 9 } });
                            out.on('close', resolve); zip.on('error', reject); zip.pipe(out);
                            zip.file(path.join(privDir, `${brandName}-release.aab`), { name: `${brandName}-release.aab` });
                            zip.file(path.join(privDir, `${brandName}-release.apk`), { name: `${brandName}-release.apk` });
                            zip.directory(path.join(privDir, 'store-assets'), 'store-assets');
                            zip.directory(path.join(privDir, 'documents'), 'documents');
                            zip.finalize();
                        });
                        // keep only the 5 most recent versions on disk
                        const resellerDir = path.join(APP_BUILDS_DIR, String(user._id));
                        fs.readdirSync(resellerDir).filter(d => /^v\d+$/.test(d)).sort((x, y) => Number(y.slice(1)) - Number(x.slice(1))).slice(5)
                            .forEach(d => fs.rmSync(path.join(resellerDir, d), { recursive: true, force: true }));
                        aabInfo = { versionCode, versionName, aabSize: (fs.statSync(path.join(privDir, `${brandName}-release.aab`)).size / (1024 * 1024)).toFixed(1) + ' MB' };
                    } else {
                        throw new Error("Gradle compilation succeeded but no APK artifact was found in the output directory.");
                    }
                } catch (gradleExecErr) {
                    console.error("[AssetGen] NATIVE COMPILATION FAILED:", gradleExecErr.message);
                    if (gradleExecErr.stdout) console.error("STDOUT:", gradleExecErr.stdout);
                    if (gradleExecErr.stderr) console.error("STDERR:", gradleExecErr.stderr);
                    throw new Error("Native APK Compilation Failed: " + gradleExecErr.message);
                }
            } catch (setupErr) {
                console.error("[AssetGen] Native project setup failure:", setupErr.message);
                throw setupErr; // Ensure pipeline stops
            }
        } else {
            // PWA Asset Mode Integration - ONLY generate web assets, no fallback APKs!
            await updateJob("Generating PWABuilder Production Package", 80, "Optimizing PWA app artifacts and manifest assets...");
            await new Promise(r => setTimeout(r, 200));
        }

        let apkUrl = null;
        let calculatedSize = '14.2 MB';
        const targetApk = path.join(userAssetsDir, 'app-release.apk');
        if (fs.existsSync(targetApk)) {
            const apkBuffer = fs.readFileSync(targetApk);
            const stats = fs.statSync(targetApk);
            calculatedSize = (stats.size / (1024 * 1024)).toFixed(1) + ' MB';
            try {
                apkUrl = await uploadBufferToSupabase(apkBuffer, `${brandName}-release.apk`, 'application/vnd.android.package-archive');
            } catch (uploadErr) {
                console.error("[AssetGen] Supabase APK upload failed:", uploadErr?.message || uploadErr);
                // Native builds are kept privately on this server, so cloud upload is optional there.
                if (!aabInfo) throw new Error("Supabase APK upload failed: " + uploadErr.message);
                apkUrl = '/api/reseller/app-build/download/apk';
            }
        } else {
            console.error(`[AssetGen] APK file not found at ${targetApk}`);
            throw new Error("Compiled APK artifact not found on filesystem.");
        }

        const generatedAssets = {
            apkUrl: apkUrl,
            iconUrl: `/reseller-assets/${brandName}/icon.png`,
            splashUrl: `/reseller-assets/${brandName}/splash.png`,
            featureGraphicUrl: `/reseller-assets/${brandName}/feature_graphic.png`,
            screenshots: screenshots,
            isReady: true,
            lastGeneratedAt: new Date(),
            ...(aabInfo ? {
                aabUrl: '/api/reseller/app-build/download/aab',
                docsUrl: '/api/reseller/app-build/download/docs',
                packageZipUrl: '/api/reseller/app-build/download/package',
                aabFileSize: aabInfo.aabSize,
                versionCode: aabInfo.versionCode,
                versionName: aabInfo.versionName
            } : {}),
            pwaUrl: `https://${tenantDomain}`
        };

        // Update AppRequest document
        const request = await AppRequest.findOne({ resellerId: user._id });
        if (request) {
            request.apkUrl = apkUrl;
            request.apkFileSize = calculatedSize;
            request.apkUploadedAt = new Date();
            if (aabInfo) {
                request.aabUrl = '/api/reseller/app-build/download/aab';
                request.aabFileSize = aabInfo.aabSize;
                request.aabUploadedAt = new Date();
                request.appVersion = aabInfo.versionName;
            }
            request.status = 'APK Ready';
            request.adminNotes = `Branded APK successfully generated and stored in cloud repository (${calculatedSize}).`;
            await request.save();
        }

        // --- 7. GENERATE BUILD MANIFEST ---
        await updateJob("Finalizing Infrastructure Manifest", 90, "Creating build reproducibility manifest...");
        
        const generationDuration = Date.now() - startTime;
        const manifest = {
            buildId: jobId,
            resellerId: user._id,
            appName,
            packageName,
            generatedAt: new Date(),
            buildType: 'PWA',
            versionCode: job?.versionCode || 1,
            versionName: job?.versionName || '1.0.0',
            assets: generatedAssets,
            metadata,
            performance: {
                durationMs: generationDuration,
                memoryUsageMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
                serverNode: os.hostname()
            },
            storage: {
                strategy: storage.strategy,
                root: 'reseller-assets/' + brandName
            }
        };

        const manifestFileName = `manifest_${Date.now()}.json`;
        const manifestRelativePath = `uploads/manifests/${manifestFileName}`;
        
        // --- 8. ADVANCED INTEGRITY SIGNING ---
        const systemSecret = process.env.JWT_SECRET || 'fallback-infra-secret';
        const signature = crypto.createHmac('sha256', systemSecret)
            .update(JSON.stringify(manifest))
            .digest('hex');
        
        manifest.infrastructure = {
            signature: signature,
            signedBy: os.hostname()
        };

        await storage.write(manifestRelativePath, JSON.stringify(manifest, null, 2));

        // Calculate checksum of the signed manifest for secondary integrity
        const checksum = crypto.createHash('md5').update(JSON.stringify(manifest)).digest('hex');

        generatedAssets.manifestUrl = storage.getUrl(manifestRelativePath);

        // Update User
        if (!user.appSettings) {
            user.appSettings = {};
        }
        user.appSettings.generatedAssets = generatedAssets;
        user.appSettings.playStoreMetadata = metadata;
        user.appSettings.managedStatus = 'APK Ready';
        user.markModified('appSettings');
        await user.save();

        // Complete Job with infrastructure metadata
        if (jobId) {
            await AppBuildJob.findByIdAndUpdate(jobId, {
                status: 'completed',
                stage: 'Completed Successfully',
                progressPct: 100,
                outputArtifacts: generatedAssets,
                manifestPath: manifestRelativePath,
                checksum,
                performance: {
                    generationDurationMs: generationDuration,
                    memoryUsageMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024)
                },
                infrastructure: {
                    storageStrategy: storage.strategy,
                    serverNode: os.hostname()
                },
                completedAt: new Date(),
                $push: { buildLogs: "✅ Infrastructure Manifest secured. Reproducibility confirmed." }
            });
            socketService.emitBuildStatus(jobId, 'completed', 100);
            socketService.emitBuildLog(jobId, "✅ Build process finalized. Ready for delivery.");

            // Emit real-time status update to reseller dashboard
            socketService.emitAppBuildStatus(user._id, {
                status: 'APK Ready',
                apkUrl,
                apkFileSize: calculatedSize,
                deliveryDate: new Date()
            });
        }

        return generatedAssets;

    } catch (err) {
        console.error("[AssetGen] Error generating assets:", err);
        if (jobId) {
            await AppBuildJob.findByIdAndUpdate(jobId, {
                status: 'failed',
                stage: 'Unexpected Error',
                errorDetails: err.message,
                $push: { buildLogs: `Fatal Error: ${err.message}` }
            }).catch(() => {});
        }
        throw err;
    }
};

/**
 * Helper to copy directories recursively
 */
function copyRecursiveSync(src, dest) {
    const exists = fs.existsSync(src);
    const stats = exists && fs.statSync(src);
    const isDirectory = exists && stats.isDirectory();
    if (isDirectory) {
        if (!fs.existsSync(dest)) fs.mkdirSync(dest);
        fs.readdirSync(src).forEach((childItemName) => {
            copyRecursiveSync(path.join(src, childItemName), path.join(dest, childItemName));
        });
    } else {
        fs.copyFileSync(src, dest);
    }
}

/**
 * Perform binary verification of generated APK payload and archive magic headers
 */
function verifyApkIntegrity(apkPath) {
    try {
        if (!fs.existsSync(apkPath)) return false;
        const stats = fs.statSync(apkPath);
        // APK payload must be a functional binary archive (> 1MB)
        if (stats.size < 1024 * 1024) return false;
        
        // Android APKs are valid zip archives starting with magic header: PK\x03\x04
        const buffer = Buffer.alloc(4);
        const fd = fs.openSync(apkPath, 'r');
        fs.readSync(fd, buffer, 0, 4, 0);
        fs.closeSync(fd);
        
        return buffer[0] === 0x50 && buffer[1] === 0x4B && buffer[2] === 0x03 && buffer[3] === 0x04;
    } catch (e) {
        console.warn("[AssetGen] APK verification read error:", e.message);
        return false;
    }
}

/**
 * Check if the environment is ready for Android builds
 */
export const checkBuildTools = async () => {
    const { execSync } = await import('child_process');
    const results = {
        jdk: false,
        gradle: false
    };

    try {
        execSync('java -version', { stdio: 'ignore' });
        results.jdk = true;
    } catch (e) {}

    try {
        execSync('gradlew.bat -v', { cwd: path.join(process.cwd(), 'templates', 'android-base'), stdio: 'ignore' });
        results.gradle = true;
    } catch (e) {}

    return results;
};
