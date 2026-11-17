# Flutterwave virtual account integration — as used in 9jaSub (for Kanotrust)

Source in 9jaSub: `services/flutterwaveService.js` (API calls),
`services/accountService.js` (building the request),
`controllers/flutterwaveController.js` (webhook + settlement),
`routes/paymentRoutes.js` (webhook routes). Node.js + Express + axios.

## 1. Environment variables

| Variable | Used for | Value |
|---|---|---|
| `FLW_SECRET_KEY` | `Authorization: Bearer <key>` on every Flutterwave API call | Flutterwave dashboard → Settings → API Keys → Secret key (`FLWSECK-...`) |
| `FLW_WEBHOOK_HASH` | Checked against the `verif-hash` header of incoming webhooks | Any long random string; must be the same as Flutterwave dashboard → Settings → Webhooks → Secret hash |

Never put the real values in code, chat or git. (The Flutterwave public key and
encryption key are not needed for this flow.)

## 2. IMPORTANT: one webhook URL per Flutterwave account

A Flutterwave account has a single webhook URL. 9jaSub's account currently
sends its webhooks to 9jaSub (`https://9jasub.com/api/payment/flutterwave/webhook`).

* If Kanotrust uses **the same Flutterwave account/keys**, Kanotrust's customer
  payments will be POSTed to 9jaSub, not Kanotrust. 9jaSub cannot match them to
  a user, answers with an error, and Kanotrust never hears about the payment.
  Changing the webhook URL to Kanotrust would break 9jaSub the same way.
* **Recommended:** create a separate Flutterwave account (or business) for
  Kanotrust with its own keys and its own webhook URL.
* If one account must be shared, 9jaSub needs a code change to forward
  payments it doesn't recognise (e.g. `tx_ref` starting with `KANO-`) to
  Kanotrust's webhook. Ask the 9jaSub side for that before going live.

## 3. Create a virtual account

`POST https://api.flutterwave.com/v3/virtual-account-numbers`

Headers:
```
Authorization: Bearer <FLW_SECRET_KEY>
Content-Type: application/json
```

### a) Permanent (static) account — one per customer, needs BVN or NIN
```json
{
  "email": "<unique per customer>",
  "is_permanent": true,
  "bvn": "<11-digit BVN>",            // or "nin": "<11-digit NIN>" instead
  "phonenumber": "08012345678",
  "firstname": "Ada",
  "lastname": "Okafor",
  "narration": "KANOTRUST - Ada"       // shown as the account name in bank apps
}
```

### b) Temporary (dynamic) account — one-off payment of an exact amount
```json
{
  "email": "<unique per customer>",
  "is_permanent": false,
  "amount": 5000,
  "tx_ref": "KANO-TEMP-1731840000000",  // your own unique reference
  "phonenumber": "08012345678",
  "firstname": "Ada",
  "lastname": "Okafor",
  "narration": "KANOTRUST - Ada"
}
```

How 9jaSub fills the fields:
* `email`: `<userId>@9jasub.com`, a unique address per user that the webhook can map back to the user. Kanotrust should use its own pattern, e.g. `<userId>@kanotrust.com`.
* `phonenumber`: the user's KYC phone if known, otherwise a placeholder derived from the user id.
* `firstname`/`lastname`: split from the user's name (`lastname` defaults to "Customer").
* `tx_ref` (temporary only): `TEMP-VA-<timestamp>`. Give Kanotrust's refs a distinct prefix such as `KANO-`.

### Response fields 9jaSub stores (`response.status === "success"`)
```
data.account_number          -> user.account_number
data.bank_name               -> user.bank_name
data.order_ref || data.flw_ref -> user.account_reference
data.expiry_date             -> temporary accounts only, "YYYY-MM-DD HH:MM:SS" (UTC)
```
On failure, show `error.response.data.message` to the admin; never retry blindly.

### Reference implementation (axios)
```js
import axios from "axios";

export async function createFlutterwaveVirtualAccount(u) {
  try {
    const { data } = await axios.post(
      "https://api.flutterwave.com/v3/virtual-account-numbers",
      {
        email: u.email,
        is_permanent: u.isPermanent,
        bvn: u.bvn || undefined,
        nin: u.nin || undefined,
        amount: u.amount || undefined,
        tx_ref: u.txRef || undefined,
        phonenumber: u.phone,
        firstname: u.firstname,
        lastname: u.lastname,
        narration: u.narration || "KANOTRUST"
      },
      { headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY}` }, timeout: 15000 }
    );
    return data; // { status: "success", data: { account_number, bank_name, order_ref, flw_ref, expiry_date } }
  } catch (err) {
    return { status: "error", message: err.response?.data?.message || err.message };
  }
}
```

## 4. Webhook: crediting the customer

Route: `POST /api/payment/flutterwave/webhook` (raw JSON body, no auth middleware).

Steps (same order as 9jaSub):
1. **Verify the signature:** reject with 401 unless `req.headers["verif-hash"] === process.env.FLW_WEBHOOK_HASH`.
2. Handle only `event === "charge.completed"`. For `charge.failed`, mark the matching pending transaction failed and return 200.
3. **Re-verify with Flutterwave; never trust the webhook body for money:**
   `GET https://api.flutterwave.com/v3/transactions/<data.id>/verify` with the same Bearer key.
   Continue only if `status === "success"` and `data.status === "successful"`.
   Use `amount`, `currency` and `tx_ref` from **this verify response**.
4. **Idempotency:** if a transaction with this Flutterwave `id` (store it as `gateway_id`) or this `tx_ref` is already successful, return 200 and do nothing. Flutterwave retries webhooks.
5. **Find the customer**, in this order:
   * an existing pending transaction with `reference === tx_ref`;
   * the webhook's `data.virtual_account_number` / `data.account_number` matched to the stored `user.account_number`;
   * `customer.email` in your own `<userId>@yourdomain` pattern.

   If none match, log it and do not credit.
6. Atomically move the transaction to `processing` (only if not already `success`/`processing`), credit the wallet, then mark it `success`.
7. Return 200 quickly. Return non-2xx only for real failures you want Flutterwave to retry.

## 5. Checklist for Kanotrust
- [ ] Its own Flutterwave account (or the forwarding change in 9jaSub; see section 2)
- [ ] `FLW_SECRET_KEY` and `FLW_WEBHOOK_HASH` in Kanotrust's server environment only
- [ ] Webhook URL and secret hash set in that Flutterwave dashboard
- [ ] Unique email per customer + distinct `tx_ref` prefix (`KANO-`)
- [ ] Settlement always re-verifies via `/v3/transactions/:id/verify`
- [ ] Duplicate-webhook protection (`gateway_id` / `tx_ref` already successful)
