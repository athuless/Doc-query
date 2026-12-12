BEGIN;

-- Add a status for documents undergoing replacement
ALTER TABLE public.documents
DROP CONSTRAINT IF EXISTS documents_status_check;

ALTER TABLE public.documents
ADD CONSTRAINT documents_status_check
CHECK (
    status IN (
        'processing',
        'ready',
        'failed',
        'deleting',
        'replacing'
    )
);

-- Prevent normal processing from activating
-- documents undergoing deletion or replacement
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
      AND status IN ('processing', 'ready', 'failed')
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Document is unavailable for processing';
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

-- Atomically activate the new document
-- and deactivate the old document

CREATE OR REPLACE FUNCTION public.replace_document_version(
    p_old_document_id UUID,
    p_new_document_id UUID,
    p_chunks JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, extensions
AS $$
BEGIN

    IF p_old_document_id = p_new_document_id THEN
        RAISE EXCEPTION 'Document IDs must be different';
    END IF;

    -- Lock and verify ownership of the old document
    PERFORM id
    FROM public.documents
    WHERE id = p_old_document_id
      AND user_id = auth.uid()
      AND status = 'ready'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Old document is unavailable';
    END IF;

    -- Lock and verify ownership of the new document
    PERFORM id
    FROM public.documents
    WHERE id = p_new_document_id
      AND user_id = auth.uid()
      AND status = 'replacing'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Replacement document is unavailable';
    END IF;

    -- Prepare the new document for saving chunks
    UPDATE public.documents
    SET status = 'processing'
    WHERE id = p_new_document_id
      AND user_id = auth.uid();

    -- Save new chunks and activate the new document
    PERFORM public.save_document_chunks(
        p_new_document_id,
        p_chunks
    );

    -- Immediately exclude the old version from retrieval
    UPDATE public.documents
    SET status = 'deleting'
    WHERE id = p_old_document_id
      AND user_id = auth.uid();

    -- Remove outdated chunks and embeddings
    DELETE FROM public.document_chunks
    WHERE document_id = p_old_document_id;

END;
$$;

-- Restrict function access to authenticated users
REVOKE ALL ON FUNCTION
public.save_document_chunks(UUID, JSONB)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.save_document_chunks(UUID, JSONB)
TO authenticated;

REVOKE ALL ON FUNCTION
public.replace_document_version(UUID, UUID, JSONB)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.replace_document_version(UUID, UUID, JSONB)
TO authenticated;

COMMIT;