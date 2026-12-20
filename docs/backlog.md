# Known work after consolidation

Source: the supplied GreeLooker handoff v2. This is a carry-forward list, not a new
product audit. The directory migration does not make the product launch-ready.

## Engineering follow-up

- Shop lint cleanup is complete: stable filter components preserve focus; all 48 findings and the temporary lint baseline are removed.
- Browser and disposable PostgreSQL integration checks run in CI, including authentication, cart, payments, notifications, care and consent.
- API documentation, request IDs, structured logging and readiness checks are implemented.
- Versioned migrations and a separately recorded catalog import are implemented.
- Route splitting and optimized hero images are implemented. Monitor frontend performance on the deployed site.

## Launch blockers carried from the handoff

- Security headers, production configuration checks, proxy settings and reset-token exposure protections are implemented. Rotate exposed credentials at their source and configure the approved SMS templates and merchant credentials before launch. Password-reset delivery, contact verification and session revocation are implemented.
- Commerce catalog, stock reservations, server pricing, delivery addresses, PIN-based rates, atomic mixed-cart checkout and Razorpay integration are implemented. Enable and test the merchant account with actual stock and shipping data before release.
- Google account linking and shared throttling are hardened. Verify CORS, proxy topology, consent screen and OAuth origins against deployed URLs.
- Production database TLS is required. Render private connections use the provider-supported encrypted mode with a scoped exception for its self-signed certificate.
- Home, shop and commercial content now reflect verified product and AI capabilities.

## Feature roadmap

1. Floating chat widget and intent/flow fixes — implemented and tested.
2. Expanded catalog, profiles and recommendation outcome logging — implemented with 1,000 sourced records; regional suitability review remains.
3. Python service, local retrieval and tested Node fallback implemented.
4. Trained and fine-tuned local ranker passes synthetic rule-engine agreement gates. Feedback collection, bounded personalization, observed-outcome training and gated promotion now have a tested pipeline; genuine user feedback is needed to measure improvements.
5. Photo identification and unknown handling implemented with a locally trained, eight-species model and tested upload API. Chat photo upload, collection actions, existing shop product links and persistent wishlist are implemented in Phase 7. A three-species expansion was trained on 345 additional licensed observations and rejected by the unknown-image benchmark. Wider release coverage and independent regional validation remain pending.
6. Commerce, role-protected administration, enquiry management, persisted notification preferences, SMS outbox, inbox and scheduled watering/weekly reminders are implemented. Live merchant and messaging-account verification remains.
7. Collection management, five care actions, editable care history, optional per-plant schedules, in-app care reminders and responsive navigation are implemented. Launch accessibility and device verification remain.

Seasonal tips and promotional campaigns are deferred until their underlying product features and consent flows exist. Render hosts the private AI service. Wider licensed photo datasets, non-catalog plants and guest chat remain product decisions. The first configurable SMS adapter is MSG91 for the existing Indian phone-based accounts. Commerce is India-only in INR using Razorpay.

## Production launch

Render configuration and release checks are in production-launch.md. Actual domain/service creation, merchant approval and provider delivery, business privacy and return policies, recovery drill and wider independent vision validation remain operational work.
