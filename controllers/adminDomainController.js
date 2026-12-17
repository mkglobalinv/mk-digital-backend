import User from '../models/User.js';
import CustomDomainRequest from '../models/CustomDomainRequest.js';

const DOMAIN_RE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

export const normalizeDomain = (raw) =>
    String(raw || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[\/\s.]+$/, '');

/**
 * Admin adds a custom domain on behalf of a reseller.
 * Creates (or updates) the reseller's CustomDomainRequest as "Pending Review".
 * The admin UI then calls the existing POST /domain-requests/:id/deploy to connect it.
 */
export const adminCreateDomainRequest = async (req, res) => {
    try {
        const { resellerId, domainName, registrarProvider, whatsappNumber, contactEmail } = req.body || {};
        if (!resellerId || !/^[0-9a-fA-F]{24}$/.test(String(resellerId))) {
            return res.status(400).json({ message: 'A valid reseller is required.' });
        }
        const domain = normalizeDomain(domainName);
        if (!DOMAIN_RE.test(domain)) {
            return res.status(400).json({ message: 'Invalid domain name. Use a format like example.com (no https:// or www).' });
        }

        const reseller = await User.findById(resellerId);
        if (!reseller) return res.status(404).json({ message: 'Reseller not found.' });

        const taken = await User.findOne({ customDomain: domain, _id: { $ne: reseller._id } });
        if (taken) return res.status(409).json({ message: 'This domain is already assigned to another reseller.' });
        const takenReq = await CustomDomainRequest.findOne({ domainName: domain, resellerId: { $ne: reseller._id } });
        if (takenReq) return res.status(409).json({ message: 'This domain already has a request from another reseller.' });

        let request = await CustomDomainRequest.findOne({ resellerId: reseller._id });
        if (request && request.status === 'Connected Successfully' && request.domainName === domain) {
            return res.status(409).json({ message: 'This domain is already connected for this reseller.' });
        }

        const fields = {
            domainOption: 'custom_domain',
            domainName: domain,
            status: 'Pending Review',
            lifecycleStatus: 'Added by Admin',
            deploymentStatus: 'Pending',
            sslStatus: 'Pending',
            correctionRequired: false,
        };
        if (registrarProvider) fields.registrarProvider = registrarProvider;
        if (whatsappNumber) fields.whatsappNumber = whatsappNumber;
        if (contactEmail) fields.contactEmail = contactEmail;

        if (request) {
            Object.assign(request, fields);
            await request.save();
        } else {
            request = await CustomDomainRequest.create({ resellerId: reseller._id, ...fields });
        }

        reseller.customDomain = domain;
        await reseller.save();

        res.json({ status: 'success', message: `Domain ${domain} added for ${reseller.name || reseller.email}.`, request });
    } catch (err) {
        console.error('[adminCreateDomainRequest Error]', err);
        res.status(500).json({ message: 'Failed to add domain: ' + err.message });
    }
};
