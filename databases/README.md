# DocQuery — database setup

These numbered SQL files record the Supabase setup developed for DocQuery so far. They are intended for a fresh Supabase project, not for re-running against an already configured project. Several CREATE statements are not repeatable without changes.

## Fresh project setup

1. Create a Supabase project and enable its Data API. Keep automatic API grants to new tables disabled; enable automatic Row Level Security (RLS) if available.
2. Enable email/password authentication and new user signups. Email confirmation was temporarily disabled for the take-home development environment; enable verification and configure email delivery for production.
3. Run `01_enable_vector.sql`, `02_documents.sql` and `03_documents_rls.sql` in the Supabase SQL Editor in that order.
4. In Storage, manually create a bucket named `documents`. Keep Public bucket OFF, set the maximum file size to 10 MB, and restrict allowed MIME types to `application/pdf`.
5. Run `04_storage_policies.sql`, `05_document_chunks.sql`, `06_save_chunks.sql` and `07_similarity_search.sql` in order.
6. Run the read-only `08_verify_setup.sql`. The table name and both function signatures should appear instead of NULL.

The schema uses 768-dimensional embeddings for the planned `nomic-embed-text:v1.5` model. The original PDFs are in private Storage; document metadata and chunks are in PostgreSQL. The retrieval function uses exact cosine similarity, filtering by authenticated owner and ready status.

## Current limitations and testing

- These files reconstruct the SQL from the project conversation, not a live database export. The documents table script explicitly enables RLS immediately (equivalent to selecting Run and enable RLS in the dashboard); the next script also enables it, which is safe.
- The storage bucket and authentication settings are manual prerequisites, not created by the SQL files.
- Existence checks do not prove that RLS, vector insertion or retrieval work correctly. Test with separate user accounts and real embeddings before submission.
- Authenticated users have direct owner-scoped write permissions under the current MVP policies. These policies isolate users but do not guarantee that only Express can change an owner's records or mark a document ready.
- Deleting a document row cascades to its chunks; deleting the actual stored PDF requires a separate Storage operation. Version replacement, coordinated deletion and further security hardening are not implemented by these scripts.
- No credentials, API keys or user documents are included. Keep environment files with real credentials out of Git.
