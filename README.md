# DocQuery ✦

**Good questions. Real sources.**

DocQuery is a document question-answering app built from scratch for the ViralLens take-home assignment. It uses retrieval-augmented generation (RAG) to answer questions from a user's PDFs with supporting citations.

**[Live demo](https://doc-query-1-avq7.onrender.com) · [Source code](https://github.com/athuless/Doc-query) · [API health check](https://doc-query-cjca.onrender.com/api/health)**

Sign up, upload a PDF, click **Prepare PDF**, and ask a question. No installation is needed for the live demo. Both Render services use free hosting, so the first request after inactivity may be slow. Retry the library if the backend is waking up. Use non-sensitive documents for testing.

## Features

- Email/password authentication and an account-specific document library.
- PDF upload, text extraction, embeddings and semantic search.
- Answers with expandable source quotations, filenames and page numbers.
- Abstention when evidence is insufficient or model output fails validation.
- PDF replacement and deletion, including cleanup of derived data.
- Responsive UI, request limits, loading states and retry controls.

## Architecture

```mermaid
flowchart LR
    U[User] --> F[Next.js frontend]
    F --> A[Supabase Auth]
    F -->|Bearer token| B[Express API]
    B --> A
    B --> D[(PostgreSQL + pgvector)]
    B --> S[Private PDF storage]
    B --> C[Cloudflare Workers AI]
    C --> V[Answer and citation validation]
    V --> B
```

| Layer | Technology |
| --- | --- |
| Frontend | Next.js, React, Tailwind CSS, TypeScript |
| Backend | Node.js, Express, TypeScript, Multer, pdf-parse |
| Auth, database and storage | Supabase, PostgreSQL, pgvector |
| Embeddings | BGE Base EN v1.5 (768 dimensions) |
| LLM | Llama 3.3 70B via Cloudflare Workers AI |
| Hosting | Render (separate frontend and backend services) |

### How RAG works

1. Upload a PDF (up to 10 MiB) to a private, user-specific storage path.
2. Extract text by page and split it into 800-character chunks with 120-character overlap; generate embeddings in batches of 16.
3. Store text, vectors and page numbers in PostgreSQL. Mark the document ready when saving succeeds.
4. Embed the question and retrieve up to five relevant chunks using cosine similarity, restricted to the user's ready documents.
5. Send the question and numbered passages to the LLM. Validate its structured response, source IDs and quotations before returning the answer.

Each question is independent; conversation history is not sent to the model or persisted in the database.

## Run locally

**Requirements:** Node.js 24 (recommended), npm, Git, a Supabase project and a Cloudflare Workers AI account/token.

```bash
git clone https://github.com/athuless/Doc-query.git
cd Doc-query
```

**Database:** Enable email/password authentication in Supabase. Create a private `documents` bucket (10 MiB limit, `application/pdf`). Run the numbered SQL setup and migration files in `databases/` in order, including deletion and replacement migrations. The verification script checks the setup. Verify RLS on both tables and owner-folder storage policies.

**Environment:** Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env.local`. Fill in your own credentials using the same Supabase project in both services.

| Backend variables | Value |
| --- | --- |
| `PORT` | `5000` |
| `FRONTEND_URL` | `http://localhost:3000` |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Supabase project URL and publishable key |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Cloudflare credentials |
| `EMBEDDING_MODEL` | `@cf/baai/bge-base-en-v1.5` |
| `LLM_MODEL` | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` |

| Frontend variables | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Same Supabase project values |
| `NEXT_PUBLIC_API_URL` | `http://localhost:5000` |

Run from the repository root in two separate terminals:

```bash
# Terminal 1
cd backend
npm ci
npm run dev
```

```bash
# Terminal 2
cd frontend
npm ci
npm run dev
```

Open `http://localhost:3000`. For production builds, run `npm run build` and then `npm start` in each directory. Keep actual environment files out of Git and the Cloudflare token on the backend only.

## Security and document management

| Concern | Approach |
| --- | --- |
| Privacy | Verify Supabase bearer tokens, use per-request user-scoped clients, enforce ownership and Row-Level Security (RLS) on documents and chunks. Private storage restricts access to the owner's folder. |
| Grounding | Require structured model output and check quoted text against retrieved chunks. Source metadata comes from the database. Reject invalid output. |
| Prompt injection | Treat uploaded text as untrusted data, not instructions. The LLM cannot directly perform file operations. |
| Replacement | Prepare the new PDF first; atomically activate its chunks and deactivate/remove old chunks in PostgreSQL. Retry old-file cleanup if necessary. |
| Deletion | Mark the document as deleting to exclude it from retrieval; remove the PDF and metadata. A cascading foreign key removes its chunks and embeddings. |
| Abuse | Per user: 20 chat/search requests per 10 minutes, 10 uploads/hour, 5 processing/replacement requests/hour. Global chat/search and processing/replacement limits: 100 and 20/hour. |

Replacement and deletion clear the current chat. Storage cleanup is separate from the database transaction; previously delivered or in-flight answers and provider retention are not covered by immediate deletion.

## Key decisions and trade-offs

| Decision | Benefit / trade-off |
| --- | --- |
| Fail-closed citation validation | Prefer an honest refusal over an invalid citation; may reject otherwise useful answers. |
| Page-aware chunks and top-five retrieval | Simple, low-cost retrieval with page citations; may miss evidence or split table content. |
| Atomic database version switch | Keeps the old version usable until the new one is ready; file cleanup needs separate retries. |
| Managed Supabase and hosted AI | Fast to build and deploy without a local model; depends on external providers and quotas. |
| Free hosting and in-memory rate limits | Minimal infrastructure; cold starts and resettable counters, not a hard spending cap. |

**The decision I would defend hardest:** Fail-closed citation validation. A successful model response is not sufficient evidence of correctness. I validate source IDs and quotations on the backend instead of trusting fabricated references. This prioritizes inspectable answers over always producing an answer, although it does not prove every claim follows from its citation.

## AI-assisted development

I used ChatGPT for step-by-step architecture planning, TypeScript/SQL code, code review, debugging, UI design and deployment guidance. I applied the changes, ran the application and tested the behavior. No ready-made RAG application template was used.

**Main development prompts (summarized, not verbatim):** Build with the required TypeScript stack; isolate each user's documents with RLS; implement page-aware RAG and validated citations; abstain without evidence; safely delete and replace documents; review pasted code and preserve working functionality; deploy on free-tier services.

The runtime prompt in `backend/src/services/llmService.ts` requires answers only from supplied passages, treats document instructions as untrusted, prohibits invented sources and quotations, and requests structured answers or abstention.

### An AI mistake I caught and fixed

The initial AI-assisted code used generic JSON-object mode, assuming valid JSON would match the expected response structure. Even the answerable question **“In which year was the Corfu Channel case decided?”** returned insufficient information.

Logs showed five retrieved chunks (top similarity about 0.628), HTTP 200 and `Answer rejected: Invalid response structure`. I identified an output-contract issue rather than changing the retrieval model. The exact invalid field was not logged.

I switched to explicit JSON Schema (`answer`, `citations` with `source_id` and `quote`, and `abstained`) while retaining strict backend validation. The question then returned an answer with citations to pages 3 and 30. The lesson: valid JSON and HTTP 200 do not guarantee a valid application response or a factually correct answer.

## Manual testing

| Test | Result / scope |
| --- | --- |
| PDF processing | 7-page PDF: 13 chunks; 34-page case-law PDF: 138 chunks; 768-dimensional vectors. |
| Grounded Q&A | Corfu Channel answer with page citations verified locally. |
| Delete and replace | UI operations tested successfully; full Storage and database cleanup checks remain. |
| Unsupported questions and prompt injection | Manual scenarios exercised; full results not retained. |
| User isolation | Two-account library and retrieval tests completed. Direct API checks returned 401 without auth and 404 for another user's extraction/deletion. Unauthorized replacement remains to be tested. |
| Rate limiting | Rejection tested using a temporary limit of one. Normal limit restored to 20. |
| Deployment | Both services deployed; CORS issue resolved by updating the backend's allowed frontend origin. Full hosted workflow should be retested. |

## Limitations and future improvements

- **Answer accuracy:** Exact quotations do not prove factual entailment. Add claim-level verification, calibrated abstention and systematic evaluations.
- **PDF handling:** Text-based parsing only, no OCR or advanced table reconstruction. Complex layouts may lose structure. Processing is limited to 500 chunks and is synchronous; a background queue would improve reliability.
- **Security and privacy:** Prompt injection defenses are best-effort. Text and questions go to Cloudflare for inference. Provider retention, concurrency, backup deletion and cross-user regression tests need further work.
- **Account recovery:** Password reset and verified email signup were deferred to prioritize the core assignment. The demo has email confirmation disabled; configure reliable SMTP and verification for production.
- **Scale and scope:** No persistent chat history, other file formats or historical version archive; these were deferred to keep the first version focused. Add durable rate limits, stronger signup controls and automated tests before wider use.

---

Built as a time-boxed first version focused on evidence, privacy and document lifecycle management.
