# GigWorker OS

- Use the existing checkout in isolated Cloud tasks. Create a worktree only on explicit request.
- Keep route files small and put workflow UI in features, shared primitives in components, and data access and calculations in lib.
- Store INR as integer paise. Use date-only YYYY-MM-DD work dates and Asia/Kolkata for the current business day. Keep formulas in the finance module.
- Read and write financial records using the authenticated Supabase client and RLS. Keep service-role keys and provider credentials on the backend. Never log personal or financial records.
- Use shared forest and ivory design tokens, accessible labels, and clear loading, empty, error, and provisional states.
- Read only files relevant to the task. Run targeted tests, typecheck, lint, and platform exports before release changes. Report precisely which checks ran.
