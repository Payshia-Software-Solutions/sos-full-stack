import { LMS_API_URL } from "@/lib/config";

// Call this from the browser, not from a server action. The API host firewall answers 406 to file
// uploads sent from our server; browser uploads carry the Origin and Referer headers it accepts.
export async function uploadPaymentSlip(formData: FormData) {
  try {
    const studentNumber = formData.get("studentNumber") as string;
    const amount = formData.get("amount") as string;
    const bank = formData.get("bank") as string;
    const branch = (formData.get("branch") as string) || "Pelmadulla";
    const paymentReason = (formData.get("paymentReason") as string) || "course";
    const slip = formData.get("slip") as File;

    if (!studentNumber || !amount || !bank || !slip || slip.size === 0) {
      return {
        success: false,
        message: "කරුණාකර සියලු විස්තර සහ වලංගු රිසිට්පත් ගොනුවක් (Image/PDF) තෝරන්න.",
      };
    }

    const payload = new FormData();
    payload.append("studentNumber", studentNumber);
    payload.append("number_type", "ref_number");
    payload.append("paymentReason", paymentReason);
    payload.append("amount", amount);
    payload.append("reference", studentNumber);
    payload.append("bank", bank);
    payload.append("branch", branch);
    payload.append("slip", slip);

    const res = await fetch(`${LMS_API_URL}/payment-portal-requests`, {
      method: "POST",
      body: payload,
    });

    const data = await res.json().catch(() => null);

    if (res.ok && data?.success) {
      return {
        success: true,
        message: data.message || "ගෙවීම් රිසිට්පත සාර්ථකව යොමු විය!",
        reference: data.reference,
      };
    }

    if (data?.error) {
      return {
        success: false,
        message: data.error,
      };
    }

    return {
      success: false,
      message: `රිසිට්පත යොමු කිරීමට නොහැකි විය. (Status: ${res.status})`,
    };
  } catch (err: any) {
    console.error("Failed to upload payment slip:", err);
    return {
      success: false,
      message: "ජාල සම්බන්ධතාවයේ දෝෂයකි. කරුණාකර නැවත උත්සාහ කරන්න හෝ WhatsApp මගින් රිසිට්පත එවන්න.",
    };
  }
}
