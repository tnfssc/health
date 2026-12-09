---
name: Google 100-user cap
description: The hosted app runs unverified; what that means for users and why it is read-only.
---

Google Health API scopes are restricted. Unverified apps are limited to 100 users over the
project's lifetime, with an "unverified app" warning. Verification adds an annual CASA security
assessment. The owner chose to stay under 100 users and skip verification (2026-12).

Publishing status "In production" avoids Testing mode's 7-day refresh-token expiry. `INVITE_CODES`
exists because the cap counts anyone who completes Google consent, so gating has to happen before
the redirect to Google. The app requests read scopes only, to keep the consent screen small and
leave users' data unchangeable by agents.
