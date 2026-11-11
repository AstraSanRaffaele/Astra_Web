

import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Richiesta non autorizzata." }, { status: 403 });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return NextResponse.json({ error: "Richiesta non valida." }, { status: 400 });
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user?.email || !user.email_confirmed_at) return NextResponse.json({ error: "Accedi con il tuo account confermato." }, { status: 401 });
    let body;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "Richiesta non valida." }, { status: 400 }); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Richiesta non valida." }, { status: 400 });

    const area = String(body?.area ?? "").trim();
    const availability = String(body?.availability ?? "").trim();
    const motivation = String(body?.motivation ?? "").trim();
    const applicantEmail = user.email;
    const applicantName = String(body?.applicantName ?? "").trim();

    if (!area || !availability || !motivation || !applicantName || area.length > 256 || availability.length > 2048 || motivation.length > 10000 || applicantName.length > 200 || /[\r\n]/.test(applicantName)) {
      return NextResponse.json(
        { error: "Compila tutti i campi richiesti prima di inviare la candidatura." },
        { status: 400 }
      );
    }

    const smtpHost = process.env.SMTP_HOST;
    const smtpPort = Number(process.env.SMTP_PORT ?? 587);
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;
    const mailFrom = process.env.SMTP_FROM ?? smtpUser;

    if (!smtpHost || !smtpPort || !smtpUser || !smtpPass || !mailFrom) {
      return NextResponse.json(
        { error: "Invio delle candidature temporaneamente non disponibile." },
        { status: 500 }
      );
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({
      from: `ASTRA Website <${mailFrom}>`,
      to: "erranteflavio@gmail.com",
      replyTo: applicantEmail,
      subject: `Nuova candidatura Call to Action - ${applicantName}`,
      text: [
        "Nuova candidatura ricevuta dal form Call to Action.",
        "",
        `Nome: ${applicantName}`,
        `Email: ${applicantEmail}`,
        `Area di interesse: ${area}`,
        `Disponibilità: ${availability}`,
        "",
        "Motivazione:",
        motivation,
      ].join("\n"),
      html: `
        <div style="font-family: Arial, Helvetica, sans-serif; line-height: 1.6; color: #1a1a1a;">
          <h2 style="color: #0f2f6e; margin-bottom: 16px;">Nuova candidatura Call to Action</h2>
          <p>È stata inviata una nuova candidatura dal sito ASTRA.</p>

          <table style="border-collapse: collapse; width: 100%; margin: 20px 0;">
            <tr>
              <td style="padding: 8px 0; font-weight: 700; width: 180px;">Nome</td>
              <td style="padding: 8px 0;">${escapeHtml(applicantName)}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-weight: 700;">Email</td>
              <td style="padding: 8px 0;">${escapeHtml(applicantEmail)}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-weight: 700;">Area di interesse</td>
              <td style="padding: 8px 0;">${escapeHtml(area)}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-weight: 700;">Disponibilità</td>
              <td style="padding: 8px 0;">${escapeHtml(availability)}</td>
            </tr>
          </table>

          <div style="margin-top: 20px;">
            <p style="font-weight: 700; margin-bottom: 8px;">Motivazione</p>
            <div style="padding: 14px 16px; background: #f5f7ff; border: 1px solid #dbe4ff; border-radius: 10px; white-space: pre-wrap;">
              ${escapeHtml(motivation)}
            </div>
          </div>
        </div>
      `,
    });

    return NextResponse.json({ success: true });
  } catch {

    return NextResponse.json(
      { error: "Non sono riuscito a inviare la mail. Riprova tra poco." },
      { status: 500 }
    );
  }
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#039;");
}