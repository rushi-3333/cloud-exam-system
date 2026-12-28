# Cloud Exam System

[Open cloud-exam-system](https://cloud-exam-system.vercel.app/) · [Register](https://cloud-exam-system.vercel.app/register) as a student.

Create multiple-choice exams, start timed attempts, record answers and grade submissions on the server. Students and administrators use the same React and TypeScript application. A same-origin Node function checks the HttpOnly session, applies access rules and queries MongoDB. The existing query interface keeps a compile-time SDK type for compatibility. It does not connect to Supabase.

## Local execution

Use Node 22 or newer and run `npm ci`. Copy .env.example to .env and set MONGO_URI with the database path /rushi_cloud_exam. Use a dedicated account restricted to this database. Never place server secrets in VITE_ variables.

```sh
node --env-file=.env server/local.mjs
# In another terminal
npm run dev
```

The API listens on port 3105. Vite proxies /api/data. Run `npm run build` for production. Existing Supabase migration files are historical and must not be run for this branch.

## Access and isolated fixtures

Only on an empty QA database set SAMPLE_ONLY=1. Run `node --env-file=.env server/seed.mjs /private/path/roles.json` once. Use a directory outside Git, keep the file private and set REGISTRATION_CLOSED=1 if you want to disable new accounts. Passwords are randomly generated and stored with per-user salts and scrypt. This script refuses populated account collections. No sample password belongs in frontend assets.

## Deployment checks

Import the repository root as Vite on Vercel. Configure MONGO_URI separately per environment. Use npm ci, npm run build and dist. The server creates indexes for sessions, account identities and common queries. After setting variables, redeploy the selected commit. Verify an attempt, server deadline, hidden answers, grading, result access and the post-submit edit lock. Test again after restart. Email recovery needs a mail provider. Concurrent submissions, exam closure and live monitoring need staging tests.

When SAMPLE_ONLY=1, public registrations use separate members_ collections. Existing seeded accounts retain their own data and cannot administer new members. The server decides the role and storage scope. Keep this setting stable. Set REGISTRATION_CLOSED=1 to pause signups.
