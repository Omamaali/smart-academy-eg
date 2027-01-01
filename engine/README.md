# SMART ACADEMY Engine — Foundation

This directory contains the first modular engine foundation.

## Modules

- `curriculum.js`: normalize source-derived curriculum batches.
- `content.js`: validate and normalize lesson drafts using the six allowed `academy.lesson_blocks.block_type` values.
- `quality.js`: deterministic structural checks. It does not certify academic accuracy.
- `orchestrator.js`: coordinates generation, validation, and draft persistence through injected adapters.

## Safety guarantees

- Generated lessons and blocks remain unpublished.
- No answer keys are exposed or handled by this content pipeline.
- No credentials or Supabase client are embedded in engine modules.
- The repository adapter and AI provider must be implemented server-side.
- Official curriculum status must be supported by a recorded authoritative source and human review.

## Current implementation status

This is a foundation, not a complete production engine. It still requires:
1. A server-side AI provider adapter.
2. A server-side Supabase repository adapter scoped to the `academy` schema.
3. Authentication and authorization for administrative ingestion.
4. Assessment/session RPC implementation and security tests.
5. Automated tests and Vercel deployment validation.

Do not publish generated content automatically.
