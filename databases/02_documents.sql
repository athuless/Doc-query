-- Store metadata for uploaded PDF documents.
CREATE TABLE public.documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL
        REFERENCES auth.users(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    storage_path TEXT NOT NULL UNIQUE,
    size_bytes BIGINT NOT NULL
        CHECK (size_bytes > 0 AND size_bytes <= 10485760),
    status TEXT NOT NULL DEFAULT 'processing'
        CHECK (status IN ('processing', 'ready', 'failed')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CHECK (
        storage_path = user_id::text || '/' || id::text || '.pdf'
    )
);

CREATE INDEX documents_user_id_idx
ON public.documents(user_id);

-- Enable RLS immediately so the table is not created without RLS.
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
