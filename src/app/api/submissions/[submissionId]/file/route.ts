import { NextResponse } from "next/server";
import { AuthError, getCurrentUser } from "@/lib/auth";
import { authorizeAndGetSubmissionFilePath } from "@/lib/tasks";
import { readUploadedImage } from "@/lib/uploads";

export async function GET(
  _request: Request,
  context: { params: Promise<{ submissionId: string }> },
): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }

  const { submissionId } = await context.params;
  const parsedId = Number(submissionId);
  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  }

  let filePath: string;
  try {
    filePath = await authorizeAndGetSubmissionFilePath(user, parsedId);
  } catch (err) {
    if (err instanceof AuthError) {
      if (err.code === "UNAUTHORIZED") {
        return NextResponse.json({ error: err.message }, { status: 401 });
      }
      if (err.code === "FORBIDDEN") {
        return NextResponse.json({ error: err.message }, { status: 403 });
      }
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    return NextResponse.json({ error: "خطأ داخلي" }, { status: 500 });
  }

  const loaded = await readUploadedImage(filePath);
  if (!loaded) {
    return NextResponse.json({ error: "الملف غير موجود" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(loaded.buffer), {
    status: 200,
    headers: {
      "Content-Type": loaded.mime,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
