-- Read-only check: all three values should be non-NULL.
SELECT
    to_regclass('public.document_chunks') AS chunks_table,
    to_regprocedure(
        'public.save_document_chunks(uuid,jsonb)'
    ) AS save_function,
    to_regprocedure(
        'public.match_document_chunks(text,integer)'
    ) AS search_function;
