This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Competitor research dashboard

Run `bun run dev` and open http://localhost:3000. Set `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-3.5-flash-lite` in `.env.local`. Playwright MCP must already be running at `PLAYWRIGHT_MCP_URL` (default: http://localhost:8931/mcp).

Enter a target website and research brief. Enable automatic Meta searches to extract up to five competitor names from the report and search active ads for each. You can also enter competitor names directly and choose a country. Searches use Meta keyword matching; check advertiser identity in the linked library page. Results show captured evidence, empty results, access restrictions, or errors. Research without live Google Search is explicitly labeled as candidate research.

Gemini chat supports follow-up questions using the current report and captured ad evidence. Chat does not initiate browser searches; use the research and Meta search controls. Results remain in the current browser session; use Export to save a JSON report. Public ads do not establish spend, conversions, or ROAS.

Endpoints: POST `/api/research`, `/api/competitors`, `/api/ads`, and `/api/chat`. The browser is shared by MCP; multi-step research sessions are queued to avoid overlapping navigation.

### Watching browser actions

The Watch Playwright work panel appears when research or a manual Meta search starts. It polls browser activity every second while the run is active and shows real MCP screenshots after navigation, waiting, and page reads. This is an action-by-action screenshot view, not continuous video. Each event has a timestamp, actual page URL when available, execution status, and captured details. Select a screenshot in the activity log to review an earlier page, or follow the latest frame. Screenshot failures are visible and do not fabricate evidence.

Watch artifacts are stored in the local operating system temp directory under `scout-browser-watch`, scoped to a random run ID. They are local temporary artifacts, not a hosted recording service. The client keeps the current run while the page is open.

### Gemini and Google Search failures

Website research continues without Google Search if grounding fails. The report clearly identifies unverified competitor candidates, includes the specific search error code, and only reports live search as used when grounding metadata contains search evidence. Search quota errors pause grounding attempts for 10 minutes in the running server process; temporary failures pause them for 1 minute. A server restart resets this cooldown. Transient ordinary generation failures receive one bounded retry; authentication and model-access errors fail with an explicit message. This behavior cannot increase Google's project quota.

### Saved competitor ads

Every successful Meta search saves a capture under `.data/meta-ads/` in this project (ignored by Git). Captures contain the raw page evidence, parsed individual ads, advertiser identity warning, country, timestamp, source links, and a copy of the available browser screenshot. JSON records are written atomically. They survive page refreshes and local app restarts; back up this folder to retain them when moving the project. This is local filesystem persistence, not a cloud database.

The Saved competitor ads panel loads the stored searches and shows ad cards, advertiser filtering, landing-page links, original evidence, and saved browser screenshots. Captured records reflect only the ads exposed in that page snapshot, not all ads ever run by a company. A screenshot represents the search page rather than an individual ad creative. Empty or restricted searches are retained with their status. Keyword results and advertiser names do not verify company identity.

Use GET `/api/ads` for saved search summaries, GET `/api/ads?capture=<id>` for a complete capture, and GET `/api/ads?image=<id>` for its saved screenshot.

### Visual creative library

Open `/library` or use Open visual creative library in the workspace. New Meta searches capture rendered ad-card screenshots (up to 24 visible cards per search) and save them with the ad records. The gallery deduplicates library IDs, supports advertiser and text filters, and opens larger previews. Video creatives are captured stills, not downloaded/playable media. Captures without a visual are labeled; rerun their searches to add visual previews. Only cards actually present in the loaded Meta page can be captured, and keyword-match advertiser identity remains unverified.

### Website–ad relationship comparison

Open `/relationships` (Find website–ad relationship). Enter one website plus either an uploaded ad screenshot (PNG, JPEG, or WebP up to 6 MB) or one ad selected from a saved Meta capture. Playwright reads the target website, and Gemini reads the uploaded or saved ad image, then compares the image and its extracted text and visual observations with the website evidence. Saved ads without a readable screenshot fall back to captured evidence with an explicit warning. The UI shows direct competitor, indirect competitor, unrelated, own website destination, or insufficient evidence, with reasoning and confidence. Supporting quotes are checked against the actual input evidence; unsupported non-insufficient classifications are downgraded. Advertiser ownership, unseen audience targeting, and conversion performance are not verified.

Comparison records and the website evidence are saved separately in `.data/relationships/`. Existing reports and ad captures are not overwritten. A Gemini failure preserves a comparison with insufficient evidence and a warning. The browser panel shows the target website visit. API: POST multipart form data to `/api/relationships` with `website` and `screenshot`, or with `website`, `captureId`, and `libraryId`; GET lists previous comparisons. Uploaded images are stored with comparisons and served through the same API. Image bytes and MIME type are checked before analysis.


### Continuous live browser streaming

The default browser viewer now uses Chromium's CDP screencast, streamed through `/api/live-browser` into a canvas. Frames arrive continuously while navigation, scrolling, or clicks change the controlled page; this is not polling saved screenshots. Saved action screenshots remain available only when explicitly selected from the activity log. The viewer is view-only and scoped to the current research run.

Run two terminals from this project:

1. `bun run browser` starts a dedicated Chrome/Edge profile and the Playwright MCP service.
2. `bun run dev` starts the app.

Local configuration: `PLAYWRIGHT_MCP_URL=http://127.0.0.1:8932/mcp` and `PLAYWRIGHT_CDP_URL=http://127.0.0.1:9223`. Both services must point to this same browser. The browser profile is under `scout-live-browser-profile` in the system temp directory and is separate from your everyday browser. You may override the browser executable with `SCOUT_CHROME_PATH`. Ports 8932 and 9223 bind locally. Stop the browser service with Ctrl+C when finished.

The stream reconnects after service interruptions, follows the Playwright page, and displays connection status rather than substituting stored images. Chromium sends frames on visual changes, so a stationary page may not produce new frames. Multiple simultaneous viewers are not supported as independent browser sessions; the app uses one shared automation browser. Node 22+ is required for the built-in WebSocket client.


### Gemini overload recovery

All AI generation paths use shared recovery for temporary service/deadline failures: a bounded retry, then `GEMINI_FALLBACK_MODEL` (default `gemini-3.1-flash-lite`). Models returning 503 are avoided for 60 seconds in the running server process. Each recovery call has a 55-second total budget. Quota, access, and invalid-model errors are not retried. Primary model configuration remains `GEMINI_MODEL`; research responses record the provider's actual model version when returned. If both models remain unavailable, the app reports the provider issue and retains saved captures rather than fabricating analysis.

### Five-part relationship scoring

Current scores use the match-v3 rubric requested by the user: Offer & Content Match 30, Message & Hook Alignment 25, Visual & Subject Continuity 20, CTA & Action Continuity 15, and Brand & Tone Match 10. The UI shows each criterion's points and reasoning. The total is the sum, not a probability or measured conversion metric. Scores from older rubrics are recalculated when opened.

The primary item on the exact input page is compared with the ad's primary subject. Navigation and recommended products/recipes are not the page's main subject. Confirmed different specific items cannot earn exact offer, hook, or subject-continuity points; they may retain supported CTA and brand points. Missing evidence is shown as not assessed and produces an explicit score range rather than fabricated certainty. New comparisons retain an available website viewport image alongside the ad image for the visual criterion; older records may have incomplete visual evidence.
