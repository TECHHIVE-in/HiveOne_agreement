# HiveOne Employment Agreements | Tech Hive Innovations

## Windows local demo
Extract the ZIP. Install Node.js 24 LTS. Double-click Start-HiveOne.bat or open PowerShell in the extracted folder and run

    npm ci
    npm run dev

Use the printed http://127.0.0.1 address. The demo runs as HR. Select New agreement and Create invitation. Use candidate@example.test with a fictional name. Copy the generated private code before leaving the page. Open the invitation URL in a second tab and enter the code. Refresh HR to see responses.

Local dev and npm run preview deliberately simulate identities and use temporary memory. Do not use real data or expose these servers. npm test exercises the workflow with fake records. npm run build produces dist. The static output alone has no backend.

## Vercel production
1. Create a dedicated Supabase project. Run setup.sql once in its SQL Editor. It creates a private table with row-level security. Records and base64 document data are stored together in Postgres. Files are limited to 2 MB each.
2. Disable public signups in Supabase Authentication. Add your HR user with a confirmed email and strong password. Use a dedicated project and provision only intended users. This build has one HR owner.
3. Push the extracted project root, including api, server, vercel.json and package-lock.json, to a private Git repository. Import it into Vercel. Select Vite, Node 24.x, npm ci, npm run build and dist. Alternatively run npx vercel from the root and configure the linked project before deploying to production.
4. Under Vercel project settings add the four server variables listed in .env.example. SUPABASE_URL is the HTTPS project URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY are the publishable (sb_publishable_) and secret (sb_secret_) keys, HR_OWNER is the exact confirmed HR email. Keep the secret key private, never prefix with VITE_, never commit credentials. Isolate preview data from production.
5. Deploy or redeploy. Open the HTTPS production URL and sign in. Use the root URL to sign in again after session expiry. Do not rely on an editor URL as an access control. The blank agreement template is public. Server-side checks protect candidate data and HR operations.
6. For each candidate create a confirmed Supabase Auth account with a unique password and the invitation email. Share credentials securely, separately from the invitation link. No automatic email is sent. The candidate needs their account and unique case code. No ChatGPT sharing is required on Vercel.
7. Test with fictional records in separate browsers before collecting any real IDs. Verify wrong-account rejection, upload, save, submission, HR feedback and revocation. Confirm retention and deletion procedures, upload scanning, backups and access controls before production use. Uploaded files are not malware scanned. The signature is a drawn image.
8. Existing hosted accounts, drafts and files are not migrated. This is a separate deployment. The local launcher never connects to production.

## Source
index.html and editor.html contain the portal and editor. api/hive.js handles sign-in and database access on Vercel. server/core.js implements the shared agreement workflow. vite.config.js loads the local simulator only for development and preview.
