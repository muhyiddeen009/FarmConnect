# FarmConnect

A responsive first version of FarmConnect: a welcoming website connecting local farmers and buyers. The marketplace is powered by sample produce listings, with working category filters, search, mobile navigation, saved-item toggles, and email enquiry links. The farmer workspace adds crop planning, produce inventory, order status tracking, and a simple sales snapshot.

## Run locally

Requirements: Node.js 20 or newer, a Supabase project for accounts and synced data, and an OpenAI API key for the AI farm assistant.

```bash
npm install
cp .env.example .env.local
# Fill in .env.local with your Supabase URL/key and OpenAI API key.
npm run dev
```

On Windows PowerShell, use `Copy-Item .env.example .env.local` instead of `cp`.

Open [http://localhost:3000](http://localhost:3000).

### Supabase setup

1. Create a Supabase project and copy its project URL and publishable (or legacy anon) key into `.env.local`.
2. Open the Supabase SQL Editor and run [`supabase/schema.sql`](supabase/schema.sql) to create the private workspace table and row-level security policies.
3. Enable **Realtime** for the `farm_workspaces` table if the project does not enable it through the schema script.
4. Configure email authentication and enable TOTP authenticator factors in Supabase Auth settings. Email confirmation may be enabled; in that case, confirm your address before signing in.
5. Restart the Next.js server after changing `.env.local`, then open `/farmer` and create an account. New and returning accounts must enroll or verify an authenticator app before accessing the workspace.

The authenticated workspace is saved in Supabase and updates live across signed-in devices. Supabase row-level security restricts each account to its own workspace and requires an `aal2` (MFA-verified) session. TOTP two-factor authentication is required by the app: new accounts enroll an authenticator app, and returning accounts verify a fresh code at sign-in. Without Supabase environment variables, the app remains in local demo mode and does not sync. The first signed-in account may import existing browser demo data once.

The AI assistant is available in the farmer workspace under **AI assistant** and uses the signed-in farmer's database workspace. Its OpenAI API key is read only by the server; never put it in client-side code or commit `.env.local`. OpenAI may charge for API usage. Add production-grade rate limiting and appropriate account protections before exposing this MVP publicly.

### Deploy from GitHub with Vercel

1. Push or merge the FarmConnect branch to GitHub. In Vercel, choose **Add New → Project**, import `muhyiddeen009/FarmConnect`, and select the branch containing the current app (`copilot/ai-farm-assistant`, unless it has been merged to `main`).
2. In Vercel project settings, add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `OPENAI_API_KEY`. Optionally add `OPENAI_MODEL` (defaults to `gpt-4o-mini`). Add them for Production and Preview as appropriate; never add a secret to a `NEXT_PUBLIC_` variable.
3. Deploy with Vercel's detected Next.js settings. In Supabase Authentication URL Configuration, set the Site URL to the deployed domain and add the Vercel preview URLs if you use previews.
4. Open the deployed `/farmer` page and create an account. The Supabase schema from the setup above must be installed before workspace sync will work.

Vercel automatically builds future pushes to the connected branch. GitHub Pages cannot run this app's server routes, authentication middleware, or AI API.

## Notes

- This is a frontend-first MVP; listings and prices are sample content, not live market data.
- Marketplace listings and prices are still sample content and are not connected to farmer inventory or orders.
- The AI assistant sends the signed-in account's workspace data to OpenAI when answering questions.
- Contact and enquiry actions open an email draft to `hello@farmconnect.ke`; replace this with the project's real contact address before launch.
- Product and hero photography currently loads from Unsplash.
