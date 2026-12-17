# Sensational Media Backend (server)

Express + TypeScript API for Sensational Media.

## Stack
- **Express 5** (REST API)
- **Neon Postgres** (pooled connection via `pg` + Drizzle ORM)
- **Cloudflare R2** (S3-compatible) for image uploads (presigned PUT)
- **Firebase Admin** for push notifications (web + mobile tokens)
- **Resend** for newsletter/broadcast emails (batched, respects 100/day free tier)

## Setup

```bash
cd server
npm install
cp .env.example .env
# fill in .env
npm run dev
```

Server runs on `http://localhost:4000` by default.

## Important env notes

- `DATABASE_URL`: use the **Neon pooled** connection string (host contains `-pooler`). SSL is required (handled in code).
- R2: create a bucket, create an S3 API token (Access Key ID/Secret), and set a public base URL (`R2_PUBLIC_URL`) (custom domain or r2.dev).
- Firebase: create a Firebase project, enable Cloud Messaging, generate a **service account** JSON and point `FIREBASE_SERVICE_ACCOUNT_PATH` to it (or paste JSON into `FIREBASE_SERVICE_ACCOUNT_JSON`).
- Resend: free tier allows 100 emails/day. The broadcast endpoint caps recipients per run (default 100) and supports batching.

## Scripts

- `npm run dev` - watch mode
- `npm run build` / `npm start`
- `npm run db:generate` - generate migrations from schema
- `npm run db:migrate` - run migrations
- `npm run db:push` - push schema directly (dev)

## API overview

Public:
- `GET /api/health`
- `GET /api/posts` `?category=&q=&status=published&limit=&offset=`
- `GET /api/posts/trending`
- `GET /api/posts/:slug`
- `GET /api/posts/:slug/related`
- `POST /api/posts/:slug/view`
- `POST /api/posts/:slug/like` `{ "action": "like" | "unlike" }`
- `GET /api/comments/post/:slug`
- `POST /api/comments/post/:slug` `{ authorName?, body, deviceId? }` (goes to pending moderation)
- `POST /api/subscribers/subscribe` `{ email }`
- `POST /api/subscribers/unsubscribe` `{ email }`
- `POST /api/notifications/register` `{ token, platform?, deviceId?, userAgent? }`
- `POST /api/notifications/unregister` `{ token }`

Admin (Bearer token from `/api/admin/login`):
- `POST /api/admin/login`
- `GET/POST/PATCH/DELETE /api/admin/posts...`
- `GET /api/admin/comments/pending`, `PATCH /api/admin/comments/:id`, `DELETE /api/admin/comments/:id`
- `GET /api/admin/subscribers`
- `POST /api/admin/notifications/send`
- `GET /api/admin/notifications/logs`
- `POST /api/admin/newsletter/broadcast` (Resend, batched, max 100/run default)
- `POST /api/uploads/presign` (returns presigned R2 PUT URL)

## Notification behavior (product note)
- Push is **Firebase** (FCM tokens). Register tokens only after the user has stayed on the site for a while and explicitly grants permission (frontend controls this; this API just stores tokens and sends).
- Newsletter popup should also be shown after a delay/engagement, not on immediate entry (frontend).
