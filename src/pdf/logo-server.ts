import "server-only";
import sharp from "sharp";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { b2Bucket, b2Client } from "@/lib/storage/b2";

/** Charge un logo B2 privé côté serveur et renvoie un PNG embarqué pour react-pdf. */
export async function pdfLogoDataUriFromB2(logoKey: string): Promise<string> {
  const object = await b2Client().send(new GetObjectCommand({ Bucket: b2Bucket(), Key: logoKey }));
  if (!object.Body) throw new Error("Logo B2 introuvable.");
  const input = Buffer.from(await object.Body.transformToByteArray());
  // PNG conserve transparence + proportions ; PNG/JPG/WebP acceptés en entrée. Conversion sans agrandissement.
  const png = await sharp(input).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}
