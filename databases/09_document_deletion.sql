BEGIN;

ALTER TABLE public.documents
DROP CONSTRAINT IF EXISTS documents_status_check;

ALTER TABLE public.documents
ADD CONSTRAINT documents_status_check
CHECK (
    status IN (
        'processing',
        'ready',
        'failed',
        'deleting'
    )
);

CREATE OR REPLACE FUNCTION public.save_document_chunks(
    p_document_id UUID,
    p_chunks JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, extensions
AS $$
BEGIN

    PERFORM id
    FROM public.documents
    WHERE id = p_document_id
    AND user_id = auth.uid()
    AND status <> 'deleting'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Document not found or being deleted';
    END IF;

    IF jsonb_typeof(p_chunks) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Invalid chunks';
    END IF;

    IF jsonb_array_length(p_chunks) = 0 THEN
        RAISE EXCEPTION 'No chunks provided';
    END IF;

    DELETE FROM public.document_chunks
    WHERE document_id = p_document_id;

    INSERT INTO public.document_chunks (
        document_id,
        page_number,
        chunk_index,
        content,
        embedding
    )
    SELECT
        p_document_id,
        c.page_number,
        c.chunk_index,
        c.content,
        c.embedding::vector(768)
    FROM jsonb_to_recordset(p_chunks) AS c(
        page_number INTEGER,
        chunk_index INTEGER,
        content TEXT,
        embedding TEXT
    );

    UPDATE public.documents
    SET status = 'ready'
    WHERE id = p_document_id
    AND user_id = auth.uid();

END;
$$;

REVOKE ALL ON FUNCTION public.save_document_chunks(UUID, JSONB)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.save_document_chunks(UUID, JSONB)
TO authenticated;

COMMIT;