# Life Easy

A mobile-first local services marketplace for Noida built with React, Vite, Express, Node.js and MongoDB via Mongoose. Customers can compare offers or request a named professional. Each booking records its own price terms.

## Start the MongoDB demo

Use Node.js 22.12 or newer. In PowerShell, open this project folder and run:

```powershell
npm.cmd install
npm.cmd run build
npm.cmd run demo
```

Open **http://127.0.0.1:4310**. This command starts a real single-node MongoDB replica set and the website together. The first run downloads MongoDB; subsequent runs use the local binary. Data persists under `.local/mongo-replica`. Keep this terminal open while using the app. Ctrl+C stops it. Node modules, MongoDB data and credentials are excluded from Git.

### Try a booking

1. As **Customer**, choose Electrical, select Ceiling fan repair, enter an address in a supported sector, then request responses.
2. In **Local demo**, switch to **Professional · Ravi Kumar**. Open the new request and send an offer. Repeat as Neha to compare two offers.
3. Switch back to Customer, open **My bookings**, compare minimum visit totals and arrival times, then choose a professional.
4. As the assigned professional, update the visit status, try the simulated private call, request approval for parts, and issue the bill after starting work.
5. As Customer, approve any quote and simulate payment. The **Owner** workspace shows the payout deadline and can record a completed transfer reference.
6. For a direct booking, use **Professionals** on the home page and request a named person. Mobile and computer services also support pickup and workshop handover records.

In demo mode, all names and verification records are samples. The local role selector deliberately allows role switching. The server listens on loopback. Demo payment and call actions have no external effect.

## Development

`npm.cmd run dev` starts Vite (normally http://localhost:5173) and the API on port 4300. Without a MongoDB URI this development mode persists demo data in `.local/state.json`. To use your own MongoDB, copy `.env.example` to `.env` and set `MONGODB_URI` to a dedicated database on Atlas or a replica set. Transactions reserve slots and commit changes consistently. Use the default API port with the supplied Vite proxy.

`npm.cmd run build` builds the React client. `npm.cmd start` serves the built client and API together. The MongoDB store uses separate collections for professionals, jobs, alerts and configuration.

## Implemented workflows

- Six trades, five pilot localities, service search, optional compressed job photo, immediate and scheduled requests, named professional profiles, customer-selected offers, expiry and overlapping-slot checks. Slot reservations currently assume one hour.
- Owner-managed hourly bands, professional minimum labour and travel fee, quarter-hour billing, owner-configurable labour commission. The initial commission is zero. Changes apply to new requests.
- Owner attestation of Aadhaar verification and a passed trade exam. Reviewers perform checks externally. The site stores outcomes and does not collect Aadhaar numbers or administer exam questions.
- Professional availability, WhatsApp notification queue with delivery submission results and manual retry. Recipients see the locality before assignment. The assigned professional can initiate a masked call from the website.
- Diagnostic prepayment, itemised additional work requiring customer consent, diagnostic credit on the final bill, workshop receipt and return notes, issue reporting and owner resolution.
- Customer payment through Razorpay Checkout when configured. The server checks the payment signature, capture status, currency, order and amount. The demo simulates this exchange.
- Payout due dates in India time, skipping weekends and configured holidays. The owner initiates the actual bank transfer externally and records its reference. Refunds for cancelled prepaid visits are likewise recorded after the external refund.

## Connected pilot configuration

Use a dedicated empty MongoDB database separate from the sample data. Set `DEMO_MODE=false`. Production also disables persona sign-in. Live professional profiles are created from provisioned accounts when the empty database is initialised. They start unavailable and unapproved.

| Setting | Purpose |
| --- | --- |
| MONGODB_URI | MongoDB connection string with transactions supported |
| ACCOUNTS_JSON | Privately provisioned accounts containing id, role, salt, hash, and verified E.164 phone. Include name and trade for professionals. Roles are customer, professional and owner. |
| TWILIO_SID, TWILIO_TOKEN | Twilio API credentials |
| WHATSAPP_FROM, WHATSAPP_TEMPLATE | Approved WhatsApp sender and template SID. Template variables 1, 2 and 3 are task, locality and booking ID. Configure the template button to open the website. Obtain professional opt-in before enabling delivery. |
| CALLER_ID | Voice-capable platform number in E.164 format |
| RAZORPAY_KEY, RAZORPAY_SECRET | Matching Razorpay credentials. Enable automatic capture and the required payment methods on the merchant account. |
| PORT | HTTP port, 4300 by default for npm start |
| NODE_ENV | Set to production behind an HTTPS reverse proxy for secure session cookies |

Account hashes use Node's scryptSync(password, salt, 64) encoded as hexadecimal. Treat account data, phone numbers, database and provider credentials as secrets. Connected mode is an invite-only pilot with operator-provisioned accounts. Complete provider sandbox acceptance, local telephony checks, payment reconciliation and operational testing before accepting real bookings. Browser-session recovery after payment interruptions and automated bank transfers are further deployment work. Sessions are held in memory; use one API instance for this pilot.

## Verification

`npm.cmd test` checks matching, address privacy, customer choice, direct bookings, conflict handling, billing, offer expiry and working-day calculations.

`tests/smoke.mjs` drives a real browser through the customer, professional and owner flows and checks a 390px mobile viewport. Point `TEST_URL` at an isolated running demo instance before executing `npm.cmd run test:browser`. It creates a sample booking and records a simulated settlement. Defaults to Edge and port 4301. To use Playwright's bundled Chromium, install chromium-headless-shell and set BROWSER_CHANNEL=bundled.

## Project layout

- `src/` — responsive React screens and styles
- `server/domain.js` — booking and price rules
- `server/store.js` — transactional MongoDB persistence and isolated local demo fallback
- `server/index.js` — authenticated API and web server
- `server/providers.js` — WhatsApp, masked voice calling and Razorpay adapters
- `scripts/` — local MongoDB launcher
- `tests/` — domain tests and browser workflow

