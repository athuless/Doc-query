"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";

interface Document {
  id: string;
  file_name: string;
  size_bytes: number;
  status:
    | "processing"
    | "ready"
    | "failed"
    | "deleting"
    | "replacing";
  created_at: string;
}

interface Citation {
  source_id: number;
  chunk_id: string;
  document_id: string;
  file_name: string;
  page_number: number;
  quote: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  abstained?: boolean;
}

interface DashboardProps {
  session: Session;
  onLogout: () => Promise<void>;
  authMessage: string;
}

// Icons

type IconName =
  | "spark"
  | "file"
  | "upload"
  | "arrow"
  | "logout"
  | "check"
  | "chevron"
  | "chat"
  | "lock"
  | "trash"
  | "replace";

function Icon({
  name,
  className = "h-5 w-5",
}: {
  name: IconName;
  className?: string;
}) {
  const paths: Record<IconName, ReactNode> = {
    spark: (
      <>
        <path d="M12 2l2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8L12 2Z" />
        <path d="M20 2v4M18 4h4" />
      </>
    ),

    trash: (
      <>
        <path d="M3 6h18M9 6V3h6v3" />
        <path d="M5 6l1 15h12l1-15" />
        <path d="M10 10v7M14 10v7" />
      </>
    ),

    replace: (
      <>
        <path d="M20 7v5h-5M4 17v-5h5" />
        <path d="M5 9a7 7 0 0 1 12-4l3 7M4 12l3 7a7 7 0 0 0 12-4" />
      </>
    ),

    file: (
      <>
        <path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10Z" />
        <path d="M13 3v7h7M8 14h8M8 17h5" />
      </>
    ),

    upload: (
      <path d="M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4" />
    ),

    arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,

    logout: (
      <path d="M10 4H5v16h5M10 12h10m-4-4 4 4-4 4" />
    ),

    check: <path d="m5 12 4 4L19 6" />,

    chevron: <path d="m9 18 6-6-6-6" />,

    chat: (
      <path d="M20 11a8 8 0 0 1-8 8 9 9 0 0 1-4-.9L4 20l1.2-4A8 8 0 1 1 20 11Z" />
    ),

    lock: (
      <>
        <rect x="5" y="10" width="14" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {paths[name]}
    </svg>
  );
}

export default function Dashboard({
  session,
  onLogout,
  authMessage,
}: DashboardProps) {
  // Document states

  const [documents, setDocuments] = useState<Document[]>([]);
  const [uploading, setUploading] = useState(false);
  const [loadingDocuments, setLoadingDocuments] = useState(true);
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);
  const [listError, setListError] = useState("");
  const [extracting, setExtracting] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState("");
  const [showDocuments, setShowDocuments] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<string | null>(null);

  // Chat states

  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const [chatError, setChatError] = useState("");

  const chatScroll = useRef<HTMLDivElement>(null);
  const questionInput = useRef<HTMLInputElement>(null);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  const accessToken = session.access_token;

  const readyCount = documents.filter(
    (doc) => doc.status === "ready"
  ).length;

  const hasReadyDocuments = readyCount > 0;

  const busy =
    uploading ||
    extracting !== null ||
    asking ||
    deleting !== null ||
    replacing !== null;

  const canManageDocuments =
    !busy && !loadingDocuments && !listError;

  const canAsk =
    hasReadyDocuments && canManageDocuments;

  // Fetch uploaded documents when the dashboard loads

  useEffect(() => {
    const controller = new AbortController();

    const fetchDocuments = async () => {
      setLoadingDocuments(true);
      setListError("");

      try {
        const response = await fetch(
          `${apiUrl}/api/documents`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
            signal: controller.signal,
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Unable to load documents"
          );
        }

        if (!Array.isArray(data.documents)) {
          throw new Error("Invalid document list");
        }

        if (!controller.signal.aborted) {
          setDocuments(data.documents);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setListError(
            error instanceof Error
              ? error.message
              : "Unable to load documents"
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingDocuments(false);
        }
      }
    };

    fetchDocuments();

    return () => controller.abort();
  }, [apiUrl, accessToken]);

  // Refresh document library after deletion or replacement

  const refreshDocuments = async () => {
    setLoadingDocuments(true);

    try {
      const response = await fetch(
        `${apiUrl}/api/documents`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      const data = await response.json();

      if (
        !response.ok ||
        !Array.isArray(data.documents)
      ) {
        throw new Error("Unable to refresh library");
      }

      setDocuments(data.documents);
      setListError("");

      return true;
    } catch {
      setListError(
        "Unable to confirm document status. Refresh the library before continuing."
      );

      return false;
    } finally {
      setLoadingDocuments(false);
    }
  };

  // Automatically scroll to the latest chat message

  useEffect(() => {
    const panel = chatScroll.current;

    if (panel) {
      panel.scrollTop = panel.scrollHeight;
    }
  }, [messages, asking]);

  // Clear the current conversation

  const handleClearChat = () => {
    setMessages([]);
    setQuestion("");
    setChatError("");
  };

  // Upload PDF

  const handleUpload = async (
    e: FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (!canManageDocuments) return;

    const form = e.currentTarget;
    const formData = new FormData(form);
    const file = formData.get("file");

    setMessage("");
    setMessageError(false);

    if (!(file instanceof File) || file.size === 0) {
      setMessageError(true);
      setMessage("Please select a PDF file.");
      return;
    }

    if (file.type !== "application/pdf") {
      setMessageError(true);
      setMessage("Only PDF files are allowed.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setMessageError(true);
      setMessage("File size must not exceed 10 MB.");
      return;
    }

    setUploading(true);

    try {
      const response = await fetch(
        `${apiUrl}/api/documents/upload`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          body: formData,
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Upload failed"
        );
      }

      setDocuments((previous) => [
        data.document,
        ...previous.filter(
          (doc) => doc.id !== data.document.id
        ),
      ]);

      setMessage(
        "PDF uploaded! Prepare it to start asking questions."
      );

      form.reset();
      setSelectedFile("");
    } catch (error) {
      setMessageError(true);

      setMessage(
        error instanceof Error
          ? error.message
          : "Upload failed"
      );
    } finally {
      setUploading(false);
    }
  };

  // Process PDF and store embeddings

  const handleExtract = async (documentId: string) => {
    if (!canManageDocuments) return;

    setExtracting(documentId);
    setMessage("");
    setMessageError(false);

    try {
      const response = await fetch(
        `${apiUrl}/api/documents/${documentId}/extract`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Processing failed"
        );
      }

      if (data.status !== "ready") {
        throw new Error(
          "Document processing is incomplete"
        );
      }

      setDocuments((previous) =>
        previous.map((doc) =>
          doc.id === documentId
            ? { ...doc, status: "ready" }
            : doc
        )
      );

      setMessage(
        `Ready to chat! ${data.totalPages} pages · ${data.totalChunks} searchable chunks.`
      );
    } catch (error) {
      setMessageError(true);

      setMessage(
        error instanceof Error
          ? error.message
          : "Processing failed"
      );
    } finally {
      setExtracting(null);
    }
  };

  // Ask a question

  const handleAsk = async (
    e: FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    const currentQuestion = question.trim();

    if (!currentQuestion || !canAsk) return;

    if (currentQuestion.length > 500) {
      setChatError(
        "Question must not exceed 500 characters."
      );
      return;
    }

    setChatError("");
    setAsking(true);

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: currentQuestion,
    };

    setMessages((previous) => [
      ...previous,
      userMessage,
    ]);

    setQuestion("");

    try {
      const response = await fetch(
        `${apiUrl}/api/documents/chat`,
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },

          body: JSON.stringify({
            question: currentQuestion,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to generate an answer"
        );
      }

      if (
        typeof data.answer !== "string" ||
        !Array.isArray(data.citations) ||
        typeof data.abstained !== "boolean"
      ) {
        throw new Error(
          "Invalid response from the AI service"
        );
      }

      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: data.answer,
        citations: data.citations,
        abstained: data.abstained,
      };

      setMessages((previous) => [
        ...previous,
        assistantMessage,
      ]);
    } catch (error) {
      setChatError(
        error instanceof Error
          ? error.message
          : "Unable to generate an answer"
      );

      // Restore the question so the user can retry

      setQuestion(currentQuestion);

      setMessages((previous) =>
        previous.filter(
          (msg) => msg.id !== userMessage.id
        )
      );
    } finally {
      setAsking(false);
    }
  };

  // Delete a document

  const handleDelete = async (doc: Document) => {
    if (!canManageDocuments) return;

    const confirmed = window.confirm(
      `Delete "${doc.file_name}"?\n\n` +
      "This will permanently remove the PDF, extracted text " +
      "and embeddings from your document library.\n\n" +
      "Your current chat will also be cleared."
    );

    if (!confirmed) return;

    setDeleting(doc.id);
    setMessage("");
    setMessageError(false);

    handleClearChat();

    try {
      const response = await fetch(
        `${apiUrl}/api/documents/${doc.id}`,
        {
          method: "DELETE",

          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok || data.success !== true) {
        throw new Error(
          data.message || "Unable to delete document"
        );
      }

      // Remove deleted document from the UI

      setDocuments((previous) =>
        previous.filter((item) => item.id !== doc.id)
      );

      setMessage(
        "Document and associated data deleted."
      );
    } catch (error) {
      setMessageError(true);

      setMessage(
        error instanceof Error
          ? error.message
          : "Deletion failed"
      );

      // Check whether deletion was partially completed

      await refreshDocuments();
    } finally {
      setDeleting(null);
    }
  };

  // Replace a document with a newer version

  const handleReplace = async (
    doc: Document,
    file: File
  ) => {
    if (
      !canManageDocuments ||
      doc.status !== "ready"
    ) {
      return;
    }

    setMessage("");
    setMessageError(false);

    // Validate the replacement PDF

    if (
      file.type !== "application/pdf" ||
      file.size === 0
    ) {
      setMessageError(true);
      setMessage("Please select a valid PDF file.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setMessageError(true);
      setMessage("File size must not exceed 10 MB.");
      return;
    }

    // Confirm replacement

    const confirmed = window.confirm(
      `Replace "${doc.file_name}" with "${file.name}"?\n\n` +
      "The new PDF will be processed. The old version " +
      "will no longer be used for answers after successful replacement.\n\n" +
      "Your current chat will also be cleared."
    );

    if (!confirmed) return;

    setReplacing(doc.id);

    // Remove old answers from the current conversation

    handleClearChat();

    const formData = new FormData();

    formData.append("file", file);

    try {
      const response = await fetch(
        `${apiUrl}/api/documents/${doc.id}/replace`,
        {
          method: "POST",

          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          body: formData,
        }
      );

      const data = await response.json();

      if (!response.ok || data.success !== true) {
        throw new Error(
          data.message ||
          "Document replacement failed."
        );
      }

      if (data.cleanupPending) {
        setMessage(
          "New version is ready! Retry deletion of the old PDF."
        );
      } else {
        setMessage(
          `Document replaced successfully! ${data.totalPages} pages · ${data.totalChunks} searchable chunks.`
        );
      }
    } catch (error) {
      setMessageError(true);

      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to replace document."
      );
    } finally {
      // Refresh the library even if replacement failed,
      // since the database version switch may have succeeded.

      const refreshed = await refreshDocuments();

      if (!refreshed) {
        setMessageError(true);

        setMessage(
          "Please refresh the library to confirm the replacement status."
        );
      }

      setReplacing(null);
    }
  };

  // Format file size

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // Document status label

  const getDocumentStatus = (doc: Document) => {
    if (deleting === doc.id) return "Deleting…";
    if (replacing === doc.id) return "Replacing…";
    if (extracting === doc.id) return "Processing…";

    switch (doc.status) {
      case "ready":
        return "Ready to chat";

      case "deleting":
        return "Deletion pending";

      case "replacing":
        return "Incomplete replacement";

      case "failed":
        return "Needs retry";

      default:
        return "Not prepared";
    }
  };

  // Document status colours

  const getStatusColor = (doc: Document) => {
    if (
      deleting === doc.id ||
      doc.status === "deleting" ||
      doc.status === "failed"
    ) {
      return "bg-[#f9e1d8] text-[#963e25]";
    }

    if (
      replacing === doc.id ||
      extracting === doc.id ||
      doc.status === "replacing"
    ) {
      return "bg-[#f9e9ba] text-[#79551d]";
    }

    if (doc.status === "ready") {
      return "bg-[#e2edd9] text-[#31583d]";
    }

    return "bg-[#f9e9ba] text-[#79551d]";
  };

  // Suggested questions

  const suggestions = [
    "What is [a specific concept] according to the document?",
    "What does the document say about [a topic]?",
    "What are the key facts about [a named event or case]?",
  ];

  return (
    <main className="flex min-h-screen flex-col bg-[#faf7f0] text-[#263d32] md:h-dvh md:overflow-hidden">

      {/* Header */}

      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#e5dfd3] bg-[#fffdf8] px-4 py-4 sm:px-7">

        <div className="flex items-center gap-3">

          <div className="grid h-11 w-11 -rotate-6 place-items-center rounded-2xl bg-[#244b3b] text-[#f9d88a] shadow-sm">
            <Icon name="spark" className="h-6 w-6" />
          </div>

          <div>
            <h1 className="text-2xl font-bold tracking-tight leading-none">
              Doc
              <span className="text-[#a94a2d]">
                Query.
              </span>
            </h1>

            <p className="mt-1 text-[11px] font-medium tracking-wide text-[#647064]">
              Good questions. Real sources.
            </p>
          </div>

        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-3">

          <button
            type="button"
            onClick={() =>
              setShowDocuments(!showDocuments)
            }
            aria-expanded={showDocuments}
            aria-controls="document-sidebar"
            className="rounded-xl border border-[#d9d5c9] px-3 py-2 text-xs font-semibold md:hidden"
          >
            {showDocuments ? "Hide files" : "My files"}
          </button>

          <span
            className="hidden max-w-[180px] truncate text-xs text-[#647064] sm:block"
            title={session.user.email}
          >
            {session.user.email}
          </span>

          <button
            type="button"
            onClick={onLogout}
            disabled={busy}
            className="flex items-center gap-2 rounded-xl border border-[#ded8cb] bg-white px-3 py-2 text-xs font-semibold transition hover:bg-[#f5e4d8] disabled:opacity-50"
          >
            <Icon name="logout" className="h-4 w-4" />
            Logout
          </button>

        </div>

        {authMessage && (
          <p
            role="status"
            className="w-full text-xs text-[#647064]"
          >
            {authMessage}
          </p>
        )}

      </header>

      {/* Main Layout */}

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">

        {/* Document Sidebar */}

        <aside
          id="document-sidebar"
          className={`${
            showDocuments ? "flex" : "hidden"
          } w-full shrink-0 flex-col gap-5 border-b border-[#e5dfd3] bg-[#f2eee4] p-4 sm:p-5 md:flex md:w-[310px] md:overflow-y-auto md:border-b-0 md:border-r lg:w-[340px]`}
        >

          <div className="flex items-start justify-between gap-2">

            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.19em] text-[#68776a]">
                Your workspace
              </p>

              <h2 className="mt-1 text-xl font-bold tracking-tight">
                Document library
              </h2>
            </div>

            <span className="mt-1 rounded-full bg-[#e0e8d5] px-3 py-1 text-xs font-semibold text-[#31583d]">
              {documents.length} files
            </span>

          </div>

          {/* Upload Form */}

          <form
            onSubmit={handleUpload}
            className="space-y-3"
          >

            <label
              className={`relative flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#c9c7b7] bg-[#fffdf8] p-4 text-center transition focus-within:ring-2 focus-within:ring-[#a94a2d] ${
                !canManageDocuments
                  ? "opacity-60"
                  : "cursor-pointer hover:border-[#a94a2d] hover:bg-[#fff7e9]"
              }`}
            >

              <input
                type="file"
                name="file"
                accept=".pdf,application/pdf"
                aria-label="Choose a PDF to upload"
                required
                disabled={!canManageDocuments}
                onChange={(e) =>
                  setSelectedFile(
                    e.target.files?.[0]?.name || ""
                  )
                }
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
              />

              <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f9e0c9] text-[#a94a2d]">
                <Icon name="upload" />
              </span>

              <span className="max-w-full break-all text-sm font-semibold">
                {selectedFile || "Choose a PDF"}
              </span>

              <span className="text-xs text-[#687064]">
                PDF only · up to 10 MB
              </span>

            </label>

            {/* Privacy Information */}

            <p className="flex items-start gap-2 text-[11px] leading-relaxed text-[#526353]">

              <Icon
                name="lock"
                className="mt-0.5 h-4 w-4 shrink-0"
              />

              <span>
                PDFs and extracted text are stored in Supabase.
                Text and questions are processed by Cloudflare
                Workers AI. Avoid uploading sensitive information.
              </span>

            </p>

            <button
              type="submit"
              disabled={
                !canManageDocuments || !selectedFile
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#244b3b] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#183b2d] disabled:opacity-50"
            >

              <Icon name="upload" className="h-4 w-4" />

              {uploading
                ? "Uploading…"
                : "Add to library"}

            </button>

          </form>

          {/* Document Feedback */}

          {message && (
            <p
              role={messageError ? "alert" : "status"}
              className={`rounded-xl border p-3 text-xs leading-relaxed ${
                messageError
                  ? "border-[#e4b5a4] bg-[#fff0e9] text-[#963e25]"
                  : "border-[#cbd8be] bg-[#e7efdd] text-[#31583d]"
              }`}
            >
              {message}
            </p>
          )}

          {/* Document List */}

          <div className="space-y-3">

            <div className="flex items-center justify-between gap-2">

              <h3 className="text-[11px] font-bold uppercase tracking-[.15em] text-[#68776a]">
                All documents
              </h3>

              <button
                type="button"
                onClick={() => {
                  void refreshDocuments();
                }}
                disabled={busy || loadingDocuments}
                aria-label="Refresh document library"
                title="Refresh library"
                className="rounded-lg p-2 text-[#647064] transition hover:bg-[#e0e8d5] disabled:opacity-50"
              >
                <Icon
                  name="replace"
                  className={`h-4 w-4 ${
                    loadingDocuments
                      ? "animate-spin"
                      : ""
                  }`}
                />
              </button>

            </div>

            {loadingDocuments && (
              <p
                role="status"
                className="text-sm text-[#687064]"
              >
                Loading your library…
              </p>
            )}

            {listError && (
              <div
                role="alert"
                className="rounded-xl border border-[#e4b5a4] bg-[#fff0e9] p-3"
              >

                <p className="break-words text-xs text-[#963e25]">
                  {listError}
                </p>

                <button
                  type="button"
                  disabled={busy || loadingDocuments}
                  onClick={() => {
                    void refreshDocuments();
                  }}
                  className="mt-2 text-xs font-bold text-[#a94a2d] underline disabled:opacity-50"
                >
                  Retry loading library
                </button>

              </div>
            )}

            {!loadingDocuments &&
              !listError &&
              documents.length === 0 && (
                <p className="rounded-xl border border-[#e2dccf] bg-[#fffdf8] p-4 text-sm text-[#687064]">
                  Nothing here yet. Add your first PDF above.
                </p>
              )}

            {documents.map((doc) => (

              <article
                key={doc.id}
                className="min-w-0 rounded-2xl border border-[#e1dbce] bg-[#fffdf8] p-3.5 shadow-sm"
              >

                <div className="flex items-start gap-3">

                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f1e5d7] text-[#a94a2d]">
                    <Icon name="file" />
                  </span>

                  <div className="min-w-0 flex-1">

                    <p className="break-all text-sm font-bold leading-snug">
                      {doc.file_name}
                    </p>

                    <p className="mt-1 text-xs text-[#687064]">
                      {formatFileSize(doc.size_bytes)}
                    </p>

                    {/* Document Status Badge */}

                    <span
                      className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold ${getStatusColor(doc)}`}
                    >

                      {doc.status === "ready" &&
                        deleting !== doc.id &&
                        replacing !== doc.id &&
                        extracting !== doc.id && (
                          <Icon
                            name="check"
                            className="h-3 w-3"
                          />
                        )}

                      {getDocumentStatus(doc)}

                    </span>

                  </div>

                </div>

                {/* Prepare PDF Button */}

                {doc.status !== "ready" &&
                  doc.status !== "deleting" &&
                  doc.status !== "replacing" && (

                    <button
                      type="button"
                      onClick={() =>
                        handleExtract(doc.id)
                      }
                      disabled={!canManageDocuments}
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-[#ded8cb] bg-[#f7f2e8] py-2 text-xs font-bold transition hover:border-[#a94a2d] hover:text-[#a94a2d] disabled:opacity-50"
                    >

                      <Icon
                        name="spark"
                        className="h-4 w-4"
                      />

                      {extracting === doc.id
                        ? "Preparing PDF…"
                        : "Prepare PDF"}

                    </button>

                  )}

                {/* Replace PDF Button */}

                {doc.status === "ready" && (

                  <label
                    className={`relative mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-[#cbd8be] bg-[#edf2e5] py-2.5 text-xs font-semibold text-[#31583d] transition focus-within:ring-2 focus-within:ring-[#8eaa7e] ${
                      !canManageDocuments
                        ? "cursor-not-allowed opacity-50"
                        : "cursor-pointer hover:border-[#8eaa7e] hover:bg-[#dce8cf]"
                    }`}
                  >

                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      aria-label={`Replace ${doc.file_name}`}
                      disabled={!canManageDocuments}
                      onChange={(e) => {
                        const file = e.target.files?.[0];

                        e.target.value = "";

                        if (file) {
                          void handleReplace(doc, file);
                        }
                      }}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                    />

                    <Icon
                      name="replace"
                      className={`h-4 w-4 ${
                        replacing === doc.id
                          ? "animate-spin motion-reduce:animate-none"
                          : ""
                      }`}
                    />

                    {replacing === doc.id
                      ? "Replacing PDF…"
                      : "Replace PDF"}

                  </label>

                )}

                {/* Replacement Progress */}

                {replacing === doc.id && (
                  <p
                    role="status"
                    className="mt-2 rounded-lg bg-[#edf2e5] p-2 text-[11px] leading-relaxed text-[#31583d]"
                  >
                    Preparing the new version.
                    Your existing PDF remains available until
                    the replacement is successfully processed.
                  </p>
                )}

                {/* Incomplete Replacement Information */}

                {doc.status === "replacing" && (
                  <p className="mt-2 text-[11px] leading-relaxed text-[#79551d]">
                    This replacement was not completed.
                    Delete this temporary document and retry
                    from the original PDF.
                  </p>
                )}

                {/* Delete Document Button */}

                <button
                  type="button"
                  onClick={() => handleDelete(doc)}
                  disabled={!canManageDocuments}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-[#e8cfc4] bg-[#fff5ef] py-2 text-xs font-semibold text-[#a94a2d] transition hover:border-[#a94a2d] hover:bg-[#f9e1d8] disabled:opacity-50"
                >

                  <Icon
                    name="trash"
                    className="h-4 w-4"
                  />

                  {deleting === doc.id
                    ? "Deleting…"
                    : doc.status === "deleting"
                      ? "Retry deletion"
                      : "Delete document"}

                </button>

              </article>

            ))}

          </div>

        </aside>

        {/* Chat Section */}

        <section
          aria-label="Document chat"
          className="flex min-h-[70vh] min-w-0 flex-1 flex-col bg-[#faf7f0] md:min-h-0"
        >

          {/* Chat Header */}

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#e5dfd3] px-4 py-4 sm:px-7">

            <div>

              <h2 className="font-bold tracking-tight sm:text-lg">
                Ask your documents
              </h2>

              <p className="mt-1 flex items-center gap-2 text-xs text-[#647064]">

                <span
                  className={`h-2 w-2 rounded-full ${
                    hasReadyDocuments
                      ? "bg-[#487a4c]"
                      : "bg-[#b48b43]"
                  }`}
                />

                {readyCount}{" "}
                {readyCount === 1
                  ? "document"
                  : "documents"}{" "}
                ready

              </p>

            </div>

            <button
              type="button"
              onClick={handleClearChat}
              disabled={
                busy ||
                (!messages.length &&
                  !question &&
                  !chatError)
              }
              className="flex items-center gap-2 rounded-xl border border-[#ded8cb] bg-[#fffdf8] px-3 py-2 text-xs font-semibold transition hover:bg-[#e8eddf] disabled:opacity-50"
            >

              <Icon name="chat" className="h-4 w-4" />

              New chat

            </button>

          </div>

          {/* Chat Messages Container */}

          <div
            ref={chatScroll}
            role="log"
            aria-label="Conversation"
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-6 sm:px-7"
          >

            <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col">

              {/* Welcome Screen */}

              {messages.length === 0 ? (

                <div className="flex flex-1 flex-col justify-center py-6 sm:py-10">

                  <div className="relative mx-auto w-full max-w-xl rounded-[30px] border border-[#e4dacc] bg-[#fffdf8] px-6 py-9 text-center shadow-sm sm:px-10">

                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-2 -top-3 rotate-12 rounded-xl bg-[#f8d785] px-3 py-2 text-xl text-[#79551d] shadow-sm"
                    >
                      ✦
                    </div>

                    <div className="mx-auto mb-5 grid h-16 w-16 -rotate-6 place-items-center rounded-[22px] bg-[#e3ebd8] text-[#244b3b]">

                      <Icon
                        name="spark"
                        className="h-8 w-8"
                      />

                    </div>

                    <p className="text-[11px] font-bold uppercase tracking-[.2em] text-[#a94a2d]">
                      Less searching, more understanding
                    </p>

                    <h3 className="mt-3 text-3xl font-bold leading-tight tracking-tight sm:text-4xl">

                      Big documents.

                      <br />

                      <span className="text-[#a94a2d]">
                        Small questions.
                      </span>

                    </h3>

                    <p className="mx-auto mt-4 max-w-sm text-sm leading-relaxed text-[#647064]">
                      Meet your document study buddy. Ask a question,
                      explore an idea, and see where the answer came from.
                    </p>

                    <p className="mt-5 text-xs font-semibold text-[#31583d]">

                      {replacing
                        ? "Getting your updated document ready…"
                        : deleting
                          ? "Removing your document…"
                          : hasReadyDocuments
                            ? "Your library is ready. Try a question below!"
                            : "Add and prepare a PDF to get started."}

                    </p>

                  </div>

                  {/* Suggested Questions */}

                  <div className="mx-auto mt-6 w-full max-w-xl space-y-2">

                    <p className="px-1 text-[10px] font-bold uppercase tracking-[.16em] text-[#68776a]">
                      A little inspiration · edit the prompt
                    </p>

                    {suggestions.map((suggestion) => (

                      <button
                        type="button"
                        key={suggestion}
                        disabled={!canAsk}
                        onClick={() => {
                          setQuestion(suggestion);
                          questionInput.current?.focus();
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#e1dbce] bg-[#fffdf8] px-4 py-3 text-left text-sm font-medium transition hover:border-[#a94a2d] hover:bg-[#fff1df] disabled:opacity-50"
                      >

                        <span>{suggestion}</span>

                        <Icon
                          name="arrow"
                          className="h-4 w-4 shrink-0 text-[#a94a2d]"
                        />

                      </button>

                    ))}

                  </div>

                </div>

              ) : (

                /* Active Conversation */

                <div className="space-y-6">

                  {messages.map((msg) => (

                    <div
                      key={msg.id}
                      className={`flex min-w-0 gap-2 sm:gap-3 ${
                        msg.role === "user"
                          ? "justify-end"
                          : "justify-start"
                      }`}
                    >

                      {msg.role === "assistant" && (

                        <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#e2ebd8] text-[#244b3b]">

                          <Icon
                            name="spark"
                            className="h-4 w-4"
                          />

                        </span>

                      )}

                      <article
                        className={`min-w-0 max-w-[90%] rounded-2xl px-4 py-4 sm:px-5 ${
                          msg.role === "user"
                            ? "rounded-tr-sm bg-[#244b3b] text-white"
                            : "flex-1 rounded-tl-sm border border-[#e1dbce] bg-[#fffdf8] shadow-sm"
                        }`}
                      >

                        <p
                          className={`mb-2 text-[11px] font-bold uppercase tracking-wider ${
                            msg.role === "user"
                              ? "text-[#dce9d9]"
                              : "text-[#68776a]"
                          }`}
                        >

                          {msg.role === "user"
                            ? "You"
                            : "DocQuery"}

                        </p>

                        {msg.abstained && (

                          <span className="mb-3 inline-flex rounded-full bg-[#f9e9ba] px-3 py-1 text-xs font-semibold text-[#79551d]">
                            Insufficient information
                          </span>

                        )}

                        <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm leading-7 sm:text-[15px]">
                          {msg.content}
                        </p>

                        {/* Source Citations */}

                        {msg.citations &&
                          msg.citations.length > 0 && (

                            <div className="mt-5 border-t border-[#e8e1d6] pt-4">

                              <h4 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#31583d]">

                                <Icon
                                  name="file"
                                  className="h-4 w-4"
                                />

                                Supporting sources (
                                {msg.citations.length})

                              </h4>

                              <div className="space-y-2">

                                {msg.citations.map(
                                  (citation, index) => (

                                    <details
                                      key={`${citation.chunk_id}-${index}`}
                                      className="group min-w-0 rounded-xl border border-[#e0decd] bg-[#f4f3e9] p-3"
                                    >

                                      <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold [&::-webkit-details-marker]:hidden">

                                        <span className="shrink-0 rounded-md bg-[#e0e9d5] px-2 py-1 text-[#31583d]">
                                          [{citation.source_id}]
                                        </span>

                                        <span className="min-w-0 flex-1 break-all">
                                          {citation.file_name}
                                        </span>

                                        <span className="shrink-0 rounded-full bg-white px-2 py-1 text-[#647064]">
                                          p. {citation.page_number}
                                        </span>

                                        <Icon
                                          name="chevron"
                                          className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90"
                                        />

                                      </summary>

                                      <blockquote className="mt-3 whitespace-pre-wrap break-words [overflow-wrap:anywhere] border-l-2 border-[#8eaa7e] pl-3 text-sm leading-relaxed text-[#526353]">
                                        {citation.quote}
                                      </blockquote>

                                    </details>

                                  )
                                )}

                              </div>

                            </div>

                          )}

                      </article>

                    </div>

                  ))}

                  {/* AI Loading Animation */}

                  {asking && (

                    <div
                      role="status"
                      className="flex items-center gap-3"
                    >

                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#e2ebd8] text-[#244b3b]">

                        <Icon
                          name="spark"
                          className="h-4 w-4"
                        />

                      </span>

                      <div className="flex items-center gap-3 rounded-2xl border border-[#e1dbce] bg-[#fffdf8] px-4 py-3 text-xs text-[#647064]">

                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#8eaa7e] border-t-transparent motion-reduce:animate-none" />

                        Reading your documents…

                      </div>

                    </div>

                  )}

                </div>

              )}

            </div>

          </div>

          {/* Chat Input Area */}

          <div className="shrink-0 border-t border-[#e5dfd3] bg-[#faf7f0] px-4 pb-4 pt-3 sm:px-7">

            <div className="mx-auto w-full max-w-3xl">

              {chatError && (

                <div
                  role="alert"
                  className="mb-3 rounded-xl border border-[#e4b5a4] bg-[#fff0e9] p-3 text-sm text-[#963e25]"
                >
                  {chatError}
                </div>

              )}

              <form
                onSubmit={handleAsk}
                className="flex min-w-0 items-center gap-2 rounded-2xl border border-[#d9d5c9] bg-[#fffdf8] p-2 shadow-sm focus-within:border-[#487a4c] focus-within:ring-2 focus-within:ring-[#d8e4ce]"
              >

                <input
                  ref={questionInput}
                  type="text"
                  value={question}
                  onChange={(e) =>
                    setQuestion(e.target.value)
                  }
                  placeholder={
                    replacing
                      ? "Updating your document…"
                      : deleting
                        ? "Deleting document…"
                        : listError
                          ? "Refresh your library to continue…"
                          : hasReadyDocuments
                            ? "What would you like to know?"
                            : "Prepare a PDF to start chatting…"
                  }
                  aria-label="Ask a question"
                  maxLength={500}
                  disabled={!canAsk}
                  className="min-w-0 flex-1 bg-transparent px-2 py-2.5 text-sm text-[#263d32] outline-none placeholder:text-[#747c70] disabled:opacity-60"
                />

                <button
                  type="submit"
                  disabled={!canAsk || !question.trim()}
                  className="flex shrink-0 items-center gap-2 rounded-xl bg-[#a94a2d] px-3 py-3 text-sm font-bold text-white transition hover:bg-[#8d3b24] disabled:opacity-45"
                >

                  <span className="hidden sm:inline">

                    {asking ? "Thinking…" : "Ask"}

                  </span>

                  <Icon
                    name="arrow"
                    className="h-5 w-5"
                  />

                  <span className="sr-only sm:hidden">
                    {asking
                      ? "Thinking"
                      : "Send question"}
                  </span>

                </button>

              </form>

              <div className="mt-2 flex flex-wrap justify-between gap-1 text-[11px] leading-relaxed text-[#647064]">

                <p>
                  Each question is independent.
                  Always check the cited sources.
                </p>

                <span>
                  {question.length}/500
                </span>

              </div>

            </div>

          </div>

        </section>

      </div>

    </main>
  );
}