# AGAT&D Orders (v2)

Next.js app for business customers, workers and admins. See [SPEC.md](SPEC.md).

```bash
npm install
npm run dev          # http://localhost:3000, against the real Firebase project
npm test             # unit tests
npm run test:e2e     # every role's flow, against an in-memory Firebase stand-in
npm run test:rules   # firestore.rules (needs gcloud; see the script)
npm run images       # rebuild public/products from ../tl
```

**Operations:** `next build` needs all five Google Sheets to be reachable. At runtime, if a sheet breaks, the last good catalog
keeps being served and the error is in the Vercel function log, so set an alert on production errors.

**Deploy:** the Vercel project's root directory is `web`. Uploads need a private Vercel Blob store connected to the
project, which provides `BLOB_READ_WRITE_TOKEN`; everything else works without it. Rules and indexes are deployed from the
repository root with `firebase deploy --only firestore`.
