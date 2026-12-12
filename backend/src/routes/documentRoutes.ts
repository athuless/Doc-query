import { Router } from "express";
import type { ErrorRequestHandler } from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { authMiddleware } from "../middleware/authmiddleware.js";
import { createUserClient } from "../config/supabase.js";
import { extractPDFText } from "../services/pdfService.js";
import { createChunks } from "../services/chunkService.js";
import { generateEmbeddings } from "../services/embeddingService.js";
import { retrieveRelevantChunks } from "../services/retrievalService.js";
import { generateAnswer } from "../services/llmService.js";
import {
  chatLimiter,
  uploadLimiter,
  processingLimiter,
  globalChatLimiter,
  globalProcessingLimiter,
} from "../middleware/rateLimitMiddleware.js";


const router = Router();

// Configure file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
    fields: 0,
  },
});

// Upload a PDF
router.post(
  "/upload",
  authMiddleware,
  uploadLimiter,
  upload.single("file"),
  async (req, res) => {
    try {
      const file = req.file;

      if (!file) {
        res.status(400).json({
          success: false,
          message: "Please select a PDF file",
        });

        return;
      }

      // Validate PDF
      if (
        file.mimetype !== "application/pdf" ||
        file.buffer.subarray(0, 5).toString() !== "%PDF-"
      ) {
        res.status(400).json({
          success: false,
          message: "Only PDF files are allowed",
        });

        return;
      }

      const user = res.locals.user;
      const accessToken = res.locals.accessToken;

      const userClient = createUserClient(accessToken);

      const documentId = randomUUID();

      const storagePath = `${user.id}/${documentId}.pdf`;

      // Upload PDF to private Supabase Storage
      const { error: uploadError } = await userClient.storage
        .from("documents")
        .upload(storagePath, file.buffer, {
          contentType: "application/pdf",
          upsert: false,
        });

      if (uploadError) {
        throw uploadError;
      }

      // Save document information
      const { data, error: databaseError } = await userClient
        .from("documents")
        .insert({
          id: documentId,
          user_id: user.id,
          file_name: file.originalname,
          storage_path: storagePath,
          size_bytes: file.size,
          status: "processing",
        })
        .select()
        .single();

      if (databaseError) {
        // Remove uploaded file if database insertion fails
        const { error: cleanupError } = await userClient.storage
          .from("documents")
          .remove([storagePath]);

        if (cleanupError) {
          console.error("Upload cleanup failed");
        }

        throw databaseError;
      }

      res.status(201).json({
        success: true,
        message: "PDF uploaded successfully",
        document: data,
      });
    } catch (error) {
      console.error("PDF upload failed");

      res.status(500).json({
        success: false,
        message: "Unable to upload document",
      });
    }
  },
);

// Get all documents belonging to the current user
router.get("/", authMiddleware, async (req, res) => {
  try {
    const user = res.locals.user;

    const userClient = createUserClient(res.locals.accessToken);

    const { data, error } = await userClient
      .from("documents")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", {
        ascending: false,
      });

    if (error) {
      throw error;
    }

    res.json({
      success: true,
      documents: data,
    });
  } catch (error) {
    console.error("Document retrieval failed");

    res.status(500).json({
      success: false,
      message: "Unable to retrieve documents",
    });
  }
});
// Ask questions about uploaded documents
router.post(
  "/chat",
  authMiddleware,
  chatLimiter,
  globalChatLimiter,
  async (req, res) => {

    try {

        const question = req.body?.question;

        // Validate question
        if (
            typeof question !== "string" ||
            question.trim().length === 0
        ) {
            res.status(400).json({
                success: false,
                message: "Please enter a question"
            });

            return;
        }

        if (question.length > 500) {
            res.status(400).json({
                success: false,
                message: "Question must not exceed 500 characters"
            });

            return;
        }

        // Create authenticated Supabase client
        const userClient = createUserClient(
            res.locals.accessToken
        );

        // Retrieve relevant chunks
        const chunks = await retrieveRelevantChunks(
            userClient,
            question.trim()
        );

        // Generate answer using the retrieved information
        const result = await generateAnswer(
            question.trim(),
            chunks
        );

        res.json({
            success: true,
            question: question.trim(),
            answer: result.answer,
            citations: result.citations,
            abstained: result.abstained
        });

    } catch (error) {

        console.error(
            "Chat request failed:",
            error instanceof Error
                ? error.message
                : "Unknown chat error"
        );

        res.status(500).json({
            success: false,
            message: "Unable to generate an answer. Please try again."
        });
    }
});

// Search uploaded documents using semantic similarity
router.post(
  "/search",
  authMiddleware,
  chatLimiter,
  globalChatLimiter,
  async (req, res) => {
  try {
    const question = req.body?.question;

    // Validate the question
    if (typeof question !== "string" || question.trim().length === 0) {
      res.status(400).json({
        success: false,
        message: "Please enter a question",
      });

      return;
    }

    if (question.length > 500) {
      res.status(400).json({
        success: false,
        message: "Question must not exceed 500 characters",
      });

      return;
    }

    // Create authenticated Supabase client
    const userClient = createUserClient(res.locals.accessToken);

    // Retrieve relevant document chunks
    const chunks = await retrieveRelevantChunks(userClient, question.trim());

    res.json({
      success: true,
      question: question.trim(),
      totalResults: chunks.length,
      chunks,
    });
  } catch (error) {
    console.error(
      "Document search failed:",
      error instanceof Error ? error.message : "Unknown search error",
    );

    res.status(500).json({
      success: false,
      message: "Unable to search documents",
    });
  }
});

// Process PDF and generate embeddings
router.post(
  "/:id/extract",
  authMiddleware,
  processingLimiter,
  globalProcessingLimiter,
  async (req, res) => {
  try {
    const documentId = req.params.id;
    const user = res.locals.user;

    const userClient = createUserClient(res.locals.accessToken);

    // Find the user's document
    const { data: document, error: documentError } = await userClient
      .from("documents")
      .select("*")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .in("status", ["processing", "ready", "failed"])
      .maybeSingle();

    if (documentError) {
      throw documentError;
    }

    if (!document) {
      res.status(404).json({
        success: false,
        message: "Document not found",
      });

      return;
    }

    // Download the private PDF
    const { data: file, error: downloadError } = await userClient.storage
      .from("documents")
      .download(document.storage_path);

    if (downloadError || !file) {
      throw new Error("Unable to download PDF");
    }

    // Convert PDF into a Buffer
    const buffer = Buffer.from(await file.arrayBuffer());

    // Extract text from PDF
    const pages = await extractPDFText(buffer);

    // Create text chunks
    const chunks = createChunks(pages);

    if (chunks.length === 0) {
      res.status(422).json({
        success: false,
        message: "No readable text found in this PDF",
      });

      return;
    }

    // Limit document processing size
    if (chunks.length > 500) {
      res.status(422).json({
        success: false,
        message: "Document exceeds the 500 chunk processing limit",
      });

      return;
    }

    // Generate embeddings using Cloudflare Workers AI
    const embeddings = await generateEmbeddings(
      chunks.map((chunk) => chunk.content),
    );

    // Combine chunks with their embeddings
    const records = chunks.map((chunk, index) => ({
      page_number: chunk.page_number,

      chunk_index: chunk.chunk_index,

      content: chunk.content,

      embedding: JSON.stringify(embeddings[index]),
    }));

    // Store chunks and embeddings in PostgreSQL
    const { error: saveError } = await userClient.rpc("save_document_chunks", {
      p_document_id: documentId,
      p_chunks: records,
    });

    if (saveError) {
      console.error("Database save failed:", saveError.code);

      throw saveError;
    }

    // Return successful processing response
    res.json({
      success: true,
      message: "Document processed successfully",
      status: "ready",
      totalPages: pages.length,
      totalChunks: chunks.length,
      embeddingDimensions: 768,
    });
  } catch (error) {
    console.error(
      "Document processing failed:",
      error instanceof Error
        ? error.message
        : "Database or storage operation failed",
    );

    res.status(500).json({
      success: false,
      message: "Unable to process document. Check AI service and backend logs.",
    });
  }
});

// Handle file upload errors
const uploadErrorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
      success: false,

      message:
        error.code === "LIMIT_FILE_SIZE"
          ? "PDF must be smaller than or equal to 10 MB"
          : "Invalid file upload",
    });

    return;
  }

  next(error);
};
// Delete a document and its associated data
router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    const documentId = req.params.id;
    const user = res.locals.user;
    const accessToken = res.locals.accessToken;

    // Validate document ID
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(documentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document ID",
      });
    }

    const userClient = createUserClient(accessToken);

    // Mark the document as deleting.
    // This immediately excludes it from semantic retrieval.
    const { data: document, error: documentError } =
      await userClient
        .from("documents")
        .update({
          status: "deleting",
        })
        .eq("id", documentId)
        .eq("user_id", user.id)
        .select("id, storage_path")
        .maybeSingle();

    if (documentError) {
      console.error(
        "Unable to mark document for deletion:",
        documentError.code
      );

      return res.status(500).json({
        success: false,
        message: "Unable to delete document",
      });
    }

    // Return 404 for missing documents or documents
    // that belong to another user.
    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found",
      });
    }

    // Delete original PDF from Supabase Storage
    const { error: storageError } =
      await userClient.storage
        .from("documents")
        .remove([document.storage_path]);

    if (storageError) {
      console.error("Document storage deletion failed");

      return res.status(500).json({
        success: false,
        status: "deleting",
        message:
          "Unable to remove PDF from storage. Please retry deletion.",
      });
    }

    // Delete document metadata.
    // Associated chunks and embeddings are deleted
    // automatically through ON DELETE CASCADE.
    const { data: deletedDocument, error: deleteError } =
      await userClient
        .from("documents")
        .delete()
        .eq("id", documentId)
        .eq("user_id", user.id)
        .eq("status", "deleting")
        .select("id")
        .maybeSingle();

    if (deleteError) {
      console.error(
        "Document database deletion failed:",
        deleteError.code
      );

      return res.status(500).json({
        success: false,
        status: "deleting",
        message:
          "Unable to finish document deletion. Please retry.",
      });
    }

    if (!deletedDocument) {
      return res.status(404).json({
        success: false,
        message: "Document not found",
      });
    }

    console.log("Document and associated data deleted");

    return res.status(200).json({
      success: true,
      message:
        "Document and associated data deleted successfully",
    });

  } catch {
    console.error("Unexpected document deletion error");

    return res.status(500).json({
      success: false,
      message: "Unable to delete document. Please try again.",
    });
  }
});
// Clean up a document marked for deletion
const cleanupReplacementDocument = async (
  userClient: ReturnType<typeof createUserClient>,
  documentId: string,
  userId: string,
  storagePath: string
): Promise<boolean> => {
  try {
    const { error: storageError } =
      await userClient.storage
        .from("documents")
        .remove([storagePath]);

    if (storageError) {
      return false;
    }

    const { error: databaseError } =
      await userClient
        .from("documents")
        .delete()
        .eq("id", documentId)
        .eq("user_id", userId)
        .eq("status", "deleting");

    return !databaseError;

  } catch {
    return false;
  }
};

// Replace an existing document with a newer version
router.post(
  "/:id/replace",
  authMiddleware,
  processingLimiter,
  globalProcessingLimiter,
  upload.single("file"),
  async (req, res) => {

    const oldDocumentId = req.params.id;
    const user = res.locals.user;

    const userClient = createUserClient(
      res.locals.accessToken
    );

    const newDocumentId = randomUUID();

    const newStoragePath =
      `${user.id}/${newDocumentId}.pdf`;

    try {

      // Validate document ID

      const uuidPattern =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

      if (!uuidPattern.test(oldDocumentId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid document ID",
        });
      }

      const file = req.file;

      // Validate replacement PDF

      if (
        !file ||
        file.size === 0 ||
        file.mimetype !== "application/pdf" ||
        file.buffer.subarray(0, 5).toString() !== "%PDF-"
      ) {
        return res.status(400).json({
          success: false,
          message: "Please select a valid PDF file",
        });
      }

      // Verify ownership and availability of old document

      const {
        data: oldDocument,
        error: oldDocumentError,
      } = await userClient
        .from("documents")
        .select("*")
        .eq("id", oldDocumentId)
        .eq("user_id", user.id)
        .eq("status", "ready")
        .maybeSingle();

      if (oldDocumentError) {
        throw oldDocumentError;
      }

      if (!oldDocument) {
        return res.status(404).json({
          success: false,
          message: "Ready document not found",
        });
      }

      // Extract the replacement PDF

      const pages = await extractPDFText(file.buffer);

      const chunks = createChunks(pages);

      if (chunks.length === 0) {
        return res.status(422).json({
          success: false,
          message: "No readable text found in the new PDF",
        });
      }

      if (chunks.length > 500) {
        return res.status(422).json({
          success: false,
          message: "Document exceeds the processing limit",
        });
      }

      // Generate embeddings for the new version

      const embeddings = await generateEmbeddings(
        chunks.map((chunk) => chunk.content)
      );

      const records = chunks.map((chunk, index) => ({
        page_number: chunk.page_number,
        chunk_index: chunk.chunk_index,
        content: chunk.content,
        embedding: JSON.stringify(embeddings[index]),
      }));

      // Create a temporary replacement record

      const { error: insertError } = await userClient
        .from("documents")
        .insert({
          id: newDocumentId,
          user_id: user.id,
          file_name: file.originalname,
          storage_path: newStoragePath,
          size_bytes: file.size,
          status: "replacing",
        });

      if (insertError) {
        throw insertError;
      }

      // Upload the new version

      const { error: uploadError } =
        await userClient.storage
          .from("documents")
          .upload(newStoragePath, file.buffer, {
            contentType: "application/pdf",
            upsert: false,
          });

      if (uploadError) {
        throw uploadError;
      }

      // Atomically switch from the old version
      // to the new version

      const { error: replaceError } =
        await userClient.rpc(
          "replace_document_version",
          {
            p_old_document_id: oldDocumentId,
            p_new_document_id: newDocumentId,
            p_chunks: records,
          }
        );

      if (replaceError) {
        throw replaceError;
      }

      // Remove the old PDF and metadata

      const cleanupSuccessful =
        await cleanupReplacementDocument(
          userClient,
          oldDocumentId,
          user.id,
          oldDocument.storage_path
        );

      console.log("Document replacement activated");

      return res.status(200).json({
        success: true,

        message: cleanupSuccessful
          ? "Document replaced successfully"
          : "New version activated. Retry deletion of the old PDF.",

        documentId: newDocumentId,
        cleanupPending: !cleanupSuccessful,
        totalPages: pages.length,
        totalChunks: chunks.length,
      });

    } catch {

      console.error("Document replacement failed");

      // Only clean up the replacement if it has
      // not already been activated.

      try {
        const { data: temporaryDocument } =
          await userClient
            .from("documents")
            .update({
              status: "deleting",
            })
            .eq("id", newDocumentId)
            .eq("user_id", user.id)
            .eq("status", "replacing")
            .select("id")
            .maybeSingle();

        if (temporaryDocument) {
          await cleanupReplacementDocument(
            userClient,
            newDocumentId,
            user.id,
            newStoragePath
          );
        }

      } catch {
        console.error("Replacement cleanup pending");
      }

      return res.status(500).json({
        success: false,
        message:
          "Unable to confirm document replacement. Refresh your library and try again.",
      });
    }
  }
);

router.use(uploadErrorHandler);

export default router;
