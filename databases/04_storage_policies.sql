-- Prerequisite: create the private documents bucket in Supabase Storage.
-- File size limit: 10 MB. Allowed MIME type: application/pdf.

-- Allow users to upload their own PDFs.
CREATE POLICY "Users upload own PDFs"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] =
        (SELECT auth.uid()::text)
);

-- Allow users to read their own PDFs.
CREATE POLICY "Users read own PDFs"
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] =
        (SELECT auth.uid()::text)
);

-- Allow users to delete their own PDFs.
CREATE POLICY "Users delete own PDFs"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] =
        (SELECT auth.uid()::text)
);
