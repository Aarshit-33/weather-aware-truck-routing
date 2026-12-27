# Deployment

[Back to the README](../README.md)

Django runs on [Render](https://render.com), the React site on [Vercel](https://vercel.com). Both have a free plan.

## 1. Django on Render

1. Choose **New > Blueprint** and select this repository. Render reads [`render.yaml`](../render.yaml).
2. Enter your `TOMTOM_API_KEY`. For `CORS_ALLOWED_ORIGINS`, enter `http://localhost:5173` for now.
3. When it is running, open `https://<your-api>.onrender.com/api/health/`. It should show `{"status":"ok"}`.

## 2. React on Vercel

1. Import this repository and choose `frontend` as the **Root Directory**.
2. Add the variable `VITE_API_URL` with the address from Render, without a slash at the end.
3. Deploy, and copy the address of the site.

## 3. Connect them

In Render, set `CORS_ALLOWED_ORIGINS` to the address of the site, such as `https://<your-site>.vercel.app`.
Browsers then allow this site to use the API, and no other.

## Settings of the server

| Variable | Meaning | Default |
|---|---|---|
| `TOMTOM_API_KEY` | Required | |
| `CORS_ALLOWED_ORIGINS` | Sites that may use the API, separated by commas | None |
| `DJANGO_PROXY_COUNT` | How many proxies stand in front of the server | 0 |
| `DAILY_CREDITS` | Trip and place searches per visitor and day | 200 |
| `DJANGO_ALLOWED_HOSTS` | Addresses of the server. Render's own is added automatically. | localhost |

**Check `DJANGO_PROXY_COUNT` once after deploying.** If it is too low, visitors share their credits.
If it is too high, visitors can fake their address. On Render it is 3, which we measured like this:

1. Set `DAILY_CREDITS` to 1 for a moment.
2. Open `/api/places/?q=boston`, then `/api/places/?q=denver`. The second one must always be refused,
   also with a made-up `X-Forwarded-For` header.
3. Open `/api/places/?q=denver` from another network. It must work.
4. Remove `DAILY_CREDITS` again.

## Free plan

Render puts a free server to sleep after 15 minutes without visitors, and waking it takes about a
minute. The page contacts the server as soon as it opens, and shows a message while it wakes up.
