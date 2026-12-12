-- Restrict document access to the authenticated owner.
ALTER TABLE public.documents
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.documents FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.documents TO authenticated;

CREATE POLICY "Users manage their own documents"
ON public.documents
FOR ALL
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
);
