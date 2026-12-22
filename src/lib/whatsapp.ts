export function normalizeWhatsAppPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0092")) {
    return digits.slice(2);
  }
  if (digits.startsWith("92") && digits.length >= 12) {
    return digits;
  }
  if (digits.startsWith("0") && digits.length === 11) {
    return `92${digits.slice(1)}`;
  }
  if (digits.startsWith("3") && digits.length === 10) {
    return `92${digits}`;
  }
  return digits;
}

export async function sendWhatsAppMessage(
  phone: string,
  text: string
): Promise<void> {
  const endpoint = process.env.WHATSAPP_API_URL;
  const apiKey = process.env.WHATSAPP_API_KEY;

  if (!endpoint || !apiKey) {
    throw new Error("WhatsApp gateway is not configured.");
  }

  const normalizedTo = normalizeWhatsAppPhone(phone);
  if (normalizedTo.length < 10) {
    throw new Error("Invalid WhatsApp phone number.");
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({
      to: normalizedTo,
      text,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => "");
    throw new Error(
      `WhatsApp API failed (${response.status}): ${bodyText.slice(0, 120)}`
    );
  }
}

export async function sendWhatsAppMessageWithRetry(
  phone: string,
  text: string,
  maxAttempts = 2
): Promise<{ ok: boolean; error?: string }> {
  let lastError = "Unknown WhatsApp delivery error";
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await sendWhatsAppMessage(phone, text);
      return { ok: true };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 750 * attempt));
      }
    }
  }
  return { ok: false, error: lastError };
}
