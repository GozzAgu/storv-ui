import { randomUUID } from 'node:crypto'
import { readMultipartFormData } from 'h3'
import { getAdminStorageBucket } from '~/server/utils/firebase-admin'
import { requireAuth } from '~/server/utils/store-auth'
import { logServerError } from '~/server/utils/log-server-error'
import { isBillingDelinquentMessage } from '~/utils/storage-billing-errors'
import { BILLING_BLOCKED_USER_MESSAGE } from '~/utils/cloud-user-messages'
import {
  IMAGE_CACHE_CONTROL,
  IMAGE_UPLOAD_MAX_BYTES,
  IMAGE_UPLOAD_TYPE,
  isWebpBytes,
} from '~/utils/image-upload-rules'

/**
 * Server-side account logo upload (Firebase Admin). Bypasses fragile browser Storage SDK issues
 * (storage/unknown from bucket/CORS/App Check). Client falls back here after client upload fails.
 */
export default defineEventHandler(async (event) => {
  // requireAuth, not a bare token check: a signed-out or disabled login, or a sign-in still
  // waiting at the 2FA prompt, can't upload.
  const { uid } = await requireAuth(event)

  const parts = await readMultipartFormData(event)
  const part = parts?.find((p) => p.name === 'file' && p.filename !== undefined)
  if (!part?.data?.length) {
    throw createError({ statusCode: 400, message: 'Expected multipart field "file"' })
  }

  // The client converts every image to WebP of at most 30 KB before upload.
  if (part.data.length > IMAGE_UPLOAD_MAX_BYTES) {
    throw createError({ statusCode: 400, message: 'Image too large (max 30 KB)' })
  }
  if (!isWebpBytes(part.data)) {
    throw createError({ statusCode: 400, message: 'Image must be WebP' })
  }

  const filename = `${Date.now()}-logo.webp`
  const objectPath = `images/${uid}/account-logo/${filename}`
  const downloadToken = randomUUID()

  const bucket = getAdminStorageBucket()
  const file = bucket.file(objectPath)

  try {
    await file.save(part.data, {
      metadata: {
        contentType: IMAGE_UPLOAD_TYPE,
        cacheControl: IMAGE_CACHE_CONTROL,
        metadata: {
          firebaseStorageDownloadTokens: downloadToken,
        },
      },
    })
  } catch (saveErr: unknown) {
    const raw =
      saveErr instanceof Error
        ? saveErr.message
        : typeof saveErr === 'object' && saveErr !== null && 'message' in saveErr
        ? String((saveErr as { message: unknown }).message)
        : String(saveErr)
    if (isBillingDelinquentMessage(raw)) {
      throw createError({
        statusCode: 402,
        statusMessage: 'Billing inactive',
        message: BILLING_BLOCKED_USER_MESSAGE,
      })
    }
    // Storage errors can name the bucket, project or service account; keep them in the logs.
    logServerError('storage/upload-account-logo', saveErr, { objectPath })
    throw createError({ statusCode: 502, message: 'Could not save the image. Please try again.' })
  }

  const bucketName = bucket.name
  const encodedPath = encodeURIComponent(objectPath)
  const url = `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodedPath}?alt=media&token=${downloadToken}`

  return { url, path: objectPath }
})
