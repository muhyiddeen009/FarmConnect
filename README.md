# FarmConnect

A responsive first version of FarmConnect: a welcoming website connecting local farmers and buyers. The marketplace is powered by sample produce listings, with working category filters, search, mobile navigation, saved-item toggles, and email enquiry links. The farmer workspace adds crop planning, produce inventory, order status tracking, and a simple sales snapshot.

## Run locally

Requirements: Node.js 18.17 or newer and an OpenAI API key to use the AI farm assistant.

```bash
npm install
cp .env.example .env.local
# Edit .env.local and replace the placeholder with your OpenAI API key.
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The assistant is available in the farmer workspace under **AI assistant**. Its API key is read only by the server; never put it in client-side code or commit `.env.local`. OpenAI may charge for API usage. This MVP has no account authentication or production-grade rate limiting, so do not expose the assistant publicly until those protections are added.

## Notes

- This is a frontend-first MVP; listings and prices are sample content, not live market data.
- The farmer workspace uses demo data saved in the current browser. It has no user accounts, shared database, or live marketplace/order integration yet.
- Questions are sent to OpenAI with the current crop, inventory, and order summaries to provide farm-specific responses.
- Contact and enquiry actions open an email draft to `hello@farmconnect.ke`; replace this with the project's real contact address before launch.
- Product and hero photography currently loads from Unsplash.
