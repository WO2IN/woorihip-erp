import { type NextRequest, NextResponse } from "next/server"
import { putStoredFile } from "@/lib/stored-files"
import { apiError, authorize } from '@/lib/api-helpers'

function sanitizeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_")
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, { editDenied: "권한이 없습니다." })
  if ('response' in auth) return auth.response
  const { user: requestUser } = auth
  try {
    const formData = await request.formData()
    const file = formData.get("file") as File | null

    if (!file) {
      return apiError("No file provided", 400)
    }

    const fileName = `${Date.now()}-${sanitizeFileName(file.name)}`
    const buffer = Buffer.from(await file.arrayBuffer())
    const ext = fileName.includes(".") ? fileName.split(".").pop()! : "jpg"
    const stored = await putStoredFile({
      domain: "equipment",
      category: "photo",
      buffer,
      mime: file.type || "application/octet-stream",
      ext,
      originalName: file.name,
      storageFileName: fileName,
      uploadedBy: requestUser.id,
      uploadedByName: requestUser.displayName,
    })

    return NextResponse.json({ url: `/${stored.objectKey}`, fileId: stored.id })
  } catch (error) {
    console.error("[v0] Upload error:", error)
    return apiError("Upload failed", 500)
  }
}
