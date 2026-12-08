# Integrations and costs

The app supports manual entries and the canonical CSV format for Swiggy, Zomato, Rapido, Zepto, Blinkit, Amazon Flex, Flipkart, independent work and custom platforms. Platform names identify ledger categories. Direct worker-account connections and automatic synchronisation require confirmed official access and are unavailable in this release.

Download the CSV template from Earnings → Import CSV. Work dates must use YYYY-MM-DD and amounts must be in INR with up to two decimals. Select one platform per upload. A batch accepts up to 500 rows and 512 KB. Identical entries are skipped, including duplicates within a single file. Import history records accepted and skipped counts.

Supabase handles Auth, PostgreSQL, private receipt storage and Edge Functions. A free development project may be sufficient, subject to current provider limits. Expect variable SMS costs and possible database, storage or bandwidth charges as usage grows. EAS build allowances and store programme fees depend on your Expo, Google and Apple accounts.

The finance assistant uses deterministic ledger queries and calculations. Optional external AI classifies question text into a supported topic while records and calculations stay in the tracker. Extra classification calls are rate-limited per authenticated account. AI usage is billed by the provider when enabled. Sentry and RevenueCat are future integrations. Payments are outside this release.

The Cloud network policy denied access to the public platform sites during development. Approved partner earnings APIs remain unverified. Confirm official access, the data contract, consent, and revocation with each provider before adding an automated connector.
