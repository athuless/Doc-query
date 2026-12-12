-- Store extracted text, page references and 768-dimensional embeddings.
SET search_path = public, extensions;

CREATE TABLE IF NOT EXISTS public.document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL
        REFERENCES public.documents(id)
        ON DELETE CASCADE,
    page_number INTEGER NOT NULL
        CHECK (page_number > 0),
    chunk_index INTEGER NOT NULL
        CHECK (chunk_index >= 0),
    content TEXT NOT NULL,
    embedding vector(768) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(document_id, chunk_index)
);

ALTER TABLE public.document_chunks
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.document_chunks
FROM anon, PUBLIC, authenticated;

GRANT SELECT, INSERT, DELETE
ON public.document_chunks
TO authenticated;

DROP POLICY IF EXISTS
"Users manage their own document chunks"
ON public.document_chunks;

CREATE POLICY "Users manage their own document chunks"
ON public.document_chunks
FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.documents
        WHERE documents.id = document_chunks.document_id
        AND documents.user_id = (SELECT auth.uid())
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.documents
        WHERE documents.id = document_chunks.document_id
        AND documents.user_id = (SELECT auth.uid())
    )
);
