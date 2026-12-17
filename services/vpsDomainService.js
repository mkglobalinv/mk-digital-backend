import { execFile } from 'child_process';
import { promisify } from 'util';
import dns from 'dns/promises';

const execFileAsync = promisify(execFile);

/**
 * VPS deployment provider: connects reseller custom domains by driving the
 * server-side `9jasub-domainctl` tool (nginx server block + Let's Encrypt).
 * Exposes the same interface as railwayService so the admin "Approve" button
 * and the domain monitor work unchanged.
 *
 * Requires the backend to run on the VPS. The Node user needs a sudoers rule
 * allowing ONLY the domainctl binary, e.g.:
 *   deploy ALL=(root) NOPASSWD: /usr/local/sbin/9jasub-domainctl
 * (not needed when running as root).
 */
class VpsDomainService {
  constructor() {
    this.bin = process.env.DOMAINCTL_BIN || '/usr/local/sbin/9jasub-domainctl';
    this.useSudo = process.env.DOMAINCTL_SUDO === '1' || (process.getuid && process.getuid() !== 0);
    this.publicIp = process.env.VPS_PUBLIC_IP;
    this.withWww = process.env.DOMAINCTL_WWW !== '0';
  }

  async run(action, domain, { www = this.withWww } = {}) {
    const args = [action, domain];
    if (www && action !== 'cert-info' && action !== 'remove') args.push('--www');
    const cmd = this.useSudo ? 'sudo' : this.bin;
    const full = this.useSudo ? ['-n', this.bin, ...args] : args;
    let stdout = '';
    try {
      ({ stdout } = await execFileAsync(cmd, full, { timeout: 180000 }));
    } catch (err) {
      stdout = err.stdout || '';
      if (!stdout) throw new Error(`domainctl ${action} failed: ${err.message}`);
    }
    const line = stdout.trim().split('\n').pop();
    let json;
    try { json = JSON.parse(line); } catch { throw new Error(`domainctl ${action}: unreadable output: ${line}`); }
    return json;
  }

  async dnsPointsHere(domain) {
    if (!this.publicIp) throw new Error('VPS_PUBLIC_IP is missing in the environment variables.');
    try {
      const ips = await dns.resolve4(domain);
      return ips.includes(this.publicIp);
    } catch {
      return false;
    }
  }

  // Step 1 (on admin Approve): create the nginx server block. No cert yet:
  // the certificate can only be issued after the reseller points DNS here.
  async createCustomDomain(domain) {
    const res = await this.run('prepare', domain);
    if (!res.ok) throw new Error(res.message || 'prepare failed');
    return { id: domain, domain, status: 'DNS_VERIFYING' };
  }

  // Polled by domainMonitor: once DNS points to the VPS, issue the cert.
  async getDomainStatus(domain) {
    const dnsRecords = [{ type: 'A', name: '@', value: this.publicIp, status: 'REQUIRED' }];
    if (this.withWww) dnsRecords.push({ type: 'A', name: 'www', value: this.publicIp, status: 'REQUIRED' });

    const info = await this.run('cert-info', domain);
    if (info.ok) {
      return { id: domain, domain, status: 'ACTIVE', sslStatus: 'ACTIVE', dnsRecords };
    }

    if (!(await this.dnsPointsHere(domain))) {
      return { id: domain, domain, status: 'DNS_VERIFYING', sslStatus: 'PENDING', dnsRecords };
    }

    const issued = await this.run('issue', domain);
    if (issued.ok) {
      return { id: domain, domain, status: 'ACTIVE', sslStatus: 'ACTIVE', dnsRecords };
    }
    console.error(`[VPS] issue failed for ${domain}: ${issued.message}`);
    // Keep retrying on later polls (the monitor's stale timeout ends it); not a hard ERROR.
    return { id: domain, domain, status: 'ACTIVE', sslStatus: 'ISSUING', dnsRecords };
  }

  async deleteCustomDomain(domain) {
    const res = await this.run('remove', domain);
    if (!res.ok) throw new Error(res.message || 'remove failed');
    return true;
  }
}

export default new VpsDomainService();
