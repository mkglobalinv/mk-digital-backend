// Admin login with the temporary ADMIN_LOGIN_OTP_REQUIRED switch.
// Runs the real login handlers against MongoDB (mongodb-memory-server).
// Email is pointed at a closed local port so every send fails fast.
//
// Run: npm i --no-save mongodb-memory-server@10 &&
//      NODE_OPTIONS=--experimental-vm-modules npx jest tests/adminLoginOtpFlag.test.js --forceExit
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';

let MongoMemoryServer;
try { ({ MongoMemoryServer } = await import('mongodb-memory-server')); } catch { MongoMemoryServer = null; }
const describeDb = MongoMemoryServer ? describe : describe.skip;

Object.assign(process.env, { EMAIL_HOST: '127.0.0.1', EMAIL_PORT: '1', EMAIL_USER: 'u', EMAIL_PASS: 'p', JWT_SECRET: 'test-jwt' });
delete process.env.ADMIN_LOGIN_OTP_REQUIRED;

const { adminLogin, adminLoginStep2, adminLoginStep3, isAdminLoginOtpRequired } = await import('../controllers/adminController.js');
const { default: User } = await import('../models/User.js');
const { default: OTP } = await import('../models/OTP.js');
const { default: Session } = await import('../models/Session.js');
const { default: AdminLog } = await import('../models/AdminLog.js');

const PASSWORD = 'Correct-Horse-9';
const call = async (handler, body) => {
    const res = {
        statusCode: 200, body: null,
        status(code) { this.statusCode = code; return this; },
        json(payload) { this.body = payload; return this; }
    };
    await handler({ body, headers: { 'user-agent': 'jest' }, socket: { remoteAddress: '127.0.0.1' }, ip: '127.0.0.1' }, res);
    return res;
};

test('flag parsing: only "false" switches OTP off; default is required', () => {
    const cases = { undefined: true, 'true': true, 'TRUE': true, 'false': false, ' False ': false, 'FALSE': false, '0': true, 'no': true, '': true, 'off': true };
    for (const [value, required] of Object.entries(cases)) {
        if (value === 'undefined') delete process.env.ADMIN_LOGIN_OTP_REQUIRED;
        else process.env.ADMIN_LOGIN_OTP_REQUIRED = value;
        expect([value, isAdminLoginOtpRequired()]).toEqual([value, required]);
    }
    delete process.env.ADMIN_LOGIN_OTP_REQUIRED;
});

describeDb('admin login', () => {
    let mongod;
    let admin;

    beforeAll(async () => {
        mongod = await MongoMemoryServer.create();
        await mongoose.connect(mongod.getUri());
    }, 120000);
    afterAll(async () => { await mongoose.disconnect(); await mongod?.stop(); });

    beforeEach(async () => {
        await Promise.all([User.deleteMany({}), OTP.deleteMany({}), Session.deleteMany({}), AdminLog.deleteMany({})]);
        admin = await User.create({ name: 'Ops Admin', email: 'ops@example.com', password: await bcrypt.hash(PASSWORD, 10), role: 'admin' });
        delete process.env.ADMIN_LOGIN_OTP_REQUIRED;
    });

    test('default (flag unset): OTP is required and the OTP step still works end to end', async () => {
        const step1 = await call(adminLogin, { email: admin.email, password: PASSWORD });
        expect(step1.statusCode).toBe(200);
        expect(step1.body).toMatchObject({ step: 2, partialToken: expect.any(String) });
        expect(step1.body.token).toBeUndefined();
        expect(await OTP.countDocuments({ userId: admin._id })).toBe(1);

        // Email cannot be sent in tests, so the existing fallback message carries the code.
        const otp = step1.body.message.match(/(\d{6})/)?.[1];
        expect(otp).toBeTruthy();
        const wrong = await call(adminLoginStep2, { partialToken: step1.body.partialToken, otp: '000000' === otp ? '111111' : '000000' });
        expect(wrong.statusCode).toBe(401);
        const step2 = await call(adminLoginStep2, { partialToken: step1.body.partialToken, otp });
        expect(step2.body).toMatchObject({ token: expect.any(String), securitySetupRequired: true });
        expect(await Session.countDocuments({ userId: admin._id })).toBe(1);
        expect((await User.findById(admin._id)).loginActivity[0].status).toBe('otp_verified');
        expect(await AdminLog.countDocuments({ action: 'ADMIN_LOGIN_OTP_BYPASSED' })).toBe(0);
    }, 60000);

    test('ADMIN_LOGIN_OTP_REQUIRED=true behaves like the default', async () => {
        process.env.ADMIN_LOGIN_OTP_REQUIRED = 'true';
        const step1 = await call(adminLogin, { email: admin.email, password: PASSWORD });
        expect(step1.body.step).toBe(2);
        expect(step1.body.token).toBeUndefined();
    }, 60000);

    test('ADMIN_LOGIN_OTP_REQUIRED=false: email + password logs in, no OTP created, bypass is logged', async () => {
        process.env.ADMIN_LOGIN_OTP_REQUIRED = 'false';
        const res = await call(adminLogin, { email: admin.email, password: PASSWORD });
        expect(res.statusCode).toBe(200);
        expect(res.body).toMatchObject({ token: expect.any(String), securitySetupRequired: true, user: { email: admin.email, role: 'admin' } });
        expect(await OTP.countDocuments({ userId: admin._id })).toBe(0);
        expect(await Session.countDocuments({ userId: admin._id, token: res.body.token })).toBe(1);
        expect((await User.findById(admin._id)).loginActivity[0].status).toBe('otp_bypassed');
        const log = await AdminLog.findOne({ action: 'ADMIN_LOGIN_OTP_BYPASSED' }).lean();
        expect(log).toMatchObject({ adminId: admin._id, details: { email: admin.email, reason: 'ADMIN_LOGIN_OTP_REQUIRED=false' } });
    }, 60000);

    test('ADMIN_LOGIN_OTP_REQUIRED=false still requires the security question when one is set', async () => {
        process.env.ADMIN_LOGIN_OTP_REQUIRED = 'false';
        await User.updateOne({ _id: admin._id }, { $set: { adminSecurityQuestionsSet: true, securityQuestions: [{ question: 'First school?', answer: 'kano primary' }] } });
        const step1 = await call(adminLogin, { email: admin.email, password: PASSWORD });
        expect(step1.body).toMatchObject({ step: 3, question: 'First school?', partialToken: expect.any(String) });
        expect(step1.body.token).toBeUndefined();

        const bad = await call(adminLoginStep3, { partialToken: step1.body.partialToken, answer: 'wrong' });
        expect(bad.statusCode).toBe(401);
        const ok = await call(adminLoginStep3, { partialToken: step1.body.partialToken, answer: ' Kano Primary ' });
        expect(ok.body).toMatchObject({ token: expect.any(String) });
    }, 60000);

    test('ADMIN_LOGIN_OTP_REQUIRED=false does not weaken the password check or lockout', async () => {
        process.env.ADMIN_LOGIN_OTP_REQUIRED = 'false';
        const res = await call(adminLogin, { email: admin.email, password: 'wrong-password' });
        expect(res.statusCode).toBe(401);
        expect(res.body.token).toBeUndefined();
        expect((await User.findById(admin._id)).failedLoginAttempts).toBe(1);

        await User.updateOne({ _id: admin._id }, { $set: { lockoutUntil: new Date(Date.now() + 600000) } });
        const locked = await call(adminLogin, { email: admin.email, password: PASSWORD });
        expect(locked.statusCode).toBe(403);
        expect(locked.body.token).toBeUndefined();

        const unknown = await call(adminLogin, { email: 'nobody@example.com', password: PASSWORD });
        expect(unknown.statusCode).toBe(401);
        expect(await Session.countDocuments({})).toBe(0);
    }, 60000);

    test('switching the flag back to true restores mandatory OTP immediately', async () => {
        process.env.ADMIN_LOGIN_OTP_REQUIRED = 'false';
        expect((await call(adminLogin, { email: admin.email, password: PASSWORD })).body.token).toBeTruthy();
        process.env.ADMIN_LOGIN_OTP_REQUIRED = 'true';
        const again = await call(adminLogin, { email: admin.email, password: PASSWORD });
        expect(again.body.step).toBe(2);
        expect(again.body.token).toBeUndefined();
    }, 60000);
});
