-- Retrieve the most relevant chunks from the caller's ready documents.
CREATE OR REPLACE FUNCTION public.match_document_chunks(
    p_query_embedding TEXT,
    p_match_count INTEGER DEFAULT 5
)
RETURNS TABLE (
    chunk_id UUID,
    document_id UUID,
    file_name TEXT,
    page_number INTEGER,
    content TEXT,
    similarity DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
    SELECT
        dc.id AS chunk_id,
        dc.document_id,
        d.file_name,
        dc.page_number,
        dc.content,
        1 - (
            dc.embedding <=> p_query_embedding::vector(768)
        ) AS similarity
    FROM public.document_chunks dc
    JOIN public.documents d
        ON d.id = dc.document_id
    WHERE d.user_id = (SELECT auth.uid())
        AND d.status = 'ready'
    ORDER BY
        dc.embedding <=> p_query_embedding::vector(768)
    LIMIT LEAST(
        GREATEST(COALESCE(p_match_count, 5), 1),
        20
    );
$$;

REVOKE ALL ON FUNCTION public.match_document_chunks(TEXT, INTEGER)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.match_document_chunks(TEXT, INTEGER)
TO authenticated;
