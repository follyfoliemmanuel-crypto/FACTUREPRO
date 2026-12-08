import { GetObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { getCurrent } from "@/lib/auth/session";
import { b2Bucket, b2Client } from "@/lib/storage/b2";

export const dynamic = "force-dynamic";

export async function GET() {
  const current = await getCurrent().catch(() => null);
  if (!current?.profile.logoKey) return NextResponse.json({ error: "Logo introuvable." }, { status: 404 });

  try {
    const object = await b2Client().send(
      new GetObjectCommand({ Bucket: b2Bucket(), Key: current.profile.logoKey }),
    );
    if (!object.Body) return NextResponse.json({ error: "Logo introuvable." }, { status: 404 });
    const bytes = await object.Body.transformToByteArray();
    return new Response(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": object.ContentType || "application/octet-stream",
        "Cache-Control": "private, max-age=300",
        "Vary": "Cookie",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    console.error("[logo] lecture B2", e);
    return NextResponse.json({ error: "Logo indisponible." }, { status: 404 });
  }
}
