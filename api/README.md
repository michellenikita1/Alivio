# Optional live OpenAI ideas for Alivio

Alivio's free starter ideas and Tiny Apps checklist work without this service. Live step help and idea generation are optional and calls a separately deployed HTTPS Worker; GitHub Pages alone cannot store a server-side secret. **ChatGPT Plus does not cover API usage.** Review OpenAI's API billing and controls before enabling this feature.

## Set up the private endpoint

1. Create a separate OpenAI API project, enable billing, set a low project spending alert and rate limits if available, and create an API key restricted to the necessary API. See [API keys](https://platform.openai.com/api-keys) and [API quickstart](https://developers.openai.com/api/docs/quickstart). Spending alerts may not be a hard spending cap.
2. Deploy the code in this folder as a Cloudflare Worker using the [Cloudflare Workers deployment guide](https://developers.cloudflare.com/workers/get-started/). The Worker must have the rate limit binding specified in wrangler.toml. Use a unique namespace ID in your account. Check the Workers plan and free limits before deployment.
3. Set the exact origin of your Alivio PWA as ALLOWED_ORIGIN (scheme and host only, no path). Set two encrypted Worker secrets: OPENAI_API_KEY and ACCESS_TOKEN. ACCESS_TOKEN is a separate random password of at least 32 characters, not the OpenAI key. Never commit either secret, put it in a GitHub Pages file or send it in chat.
4. Open Alivio > Discover > Configure AI. Enter the HTTPS Worker URL and the separate access passcode. They are held in memory for the current session; the OpenAI key never enters the app.
5. Tap Generate with OpenAI and review the confirmation. Only category-specific counts of liked, saved and skipped ideas and capped linked sales counts are sent; no notes, titles, prices, personal names, buyer records or API key are uploaded by the app.
6. Open any project checklist step and tap Ask AI about this step. Type your question. Only the step title, its built-in guidance and your question are sent by default; select the checkbox to include the project name, buyer, promise and that step’s notes. Replies appear on the step for this session. Verify that both idea generation and step help work; failed calls leave the copy-prompt options available. Revoke/rotate secrets if exposed. Check usage and billing regularly.

Model defaults to GPT-6 Luna (configurable), using a bounded response and structured JSON; see [current model details](https://developers.openai.com/api/docs/models/gpt-6-luna). The Worker checks origin, access token, request size and rate limit before making calls. Rate limiting is approximate and per Cloudflare location, not a global hard spending cap. API-side storage is disabled with store:false; provider data handling is governed by the service's policies.

No live endpoint is included in this repository. Until the separate Worker and billing are configured, use the free starter ideas.

## Source and scope
The Tiny Apps checklist paraphrases the research-to-paid-pilot approach shown in [Marketing Against the Grain, 22 Oct 2026](https://www.youtube.com/watch?v=N5sSW3eD7Ww). The local tool recommendations, payment verification, privacy protections and actual outcome logging are practical additions, not claims by the creator. Check current fees and terms at the cited provider websites.
