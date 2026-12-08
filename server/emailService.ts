import { Resend } from 'resend';
import type {
  BookingRequest,
  EmailDeliveryStatus,
  EmailTemplatesConfig,
  PrivateTripRequest,
  SiteSettings,
} from '../src/types/smartorga.ts';

function escapeHtml(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function interpolateTemplate(
  template: string,
  vars: Record<string, string | number | undefined | null>,
  escapeValues: boolean,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    const raw = String(vars[key] ?? '');
    return escapeValues ? escapeHtml(raw) : raw.replace(/[\r\n]/g, ' ');
  });
}

function textToSafeParagraphs(text: string): string {
  return escapeHtml(text)
    .split(/\n{2,}/)
    .map((block) => `<p style="margin:0 0 14px;font-size:14px;color:#334155;line-height:1.7;">${block.replace(/\n/g, '<br/>')}</p>`)
    .join('');
}

export interface EmailSendResult {
  status: EmailDeliveryStatus;
  messageId?: string;
  error?: string;
}

function getResendClient(): Resend | null {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return null;
  return new Resend(key);
}

function getFromEmail(): string {
  return process.env.RESEND_FROM_EMAIL?.trim() || 'Smart Orga <onboarding@resend.dev>';
}

function getAppUrl(): string {
  return (process.env.APP_URL?.trim() || 'http://localhost:3000').replace(/\/+$/, '');
}

function buildAgencyBookingHtml(
  booking: BookingRequest,
  appUrl: string,
  customIntroText?: string,
): string {
  const isAr = booking.language === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const adminLink = `${appUrl}/admin/bookings?ref=${encodeURIComponent(booking.bookingReference)}`;

  return `<!doctype html>
<html lang="${isAr ? 'ar' : 'fr'}" dir="${dir}">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="background:#2D73A5;color:#ffffff;padding:24px 28px;">
        <p style="margin:0;font-size:12px;letter-spacing:0.06em;text-transform:uppercase;opacity:0.9;">Smart Orga · ${isAr ? 'طلب حجز جديد' : 'Nouvelle demande de réservation'}</p>
        <h1 style="margin:8px 0 0;font-size:22px;font-weight:700;">${escapeHtml(booking.bookingReference)}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        ${
          customIntroText
            ? textToSafeParagraphs(customIntroText)
            : `<p style="margin:0 0 18px;font-size:14px;color:#475569;line-height:1.6;">
          ${isAr ? 'تم استلام طلب حجز جديد عبر الموقع. هذه رسالة طلب مبدئي بانتظار التواصل والتأكيد.' : 'Une nouvelle demande de réservation a été soumise sur le site. Il s’agit d’une demande en attente de confirmation par votre équipe.'}
        </p>`
        }
        <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:14px;">
          <tr><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">${isAr ? 'الرحلة' : 'Séjour'}</td><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;font-weight:600;text-align:${isAr ? 'left' : 'right'};">${escapeHtml(booking.tripTitle)}</td></tr>
          <tr><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">${isAr ? 'الاسم الكامل' : 'Client'}</td><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;font-weight:600;text-align:${isAr ? 'left' : 'right'};">${escapeHtml(booking.fullName)}</td></tr>
          <tr><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">${isAr ? 'الهاتف' : 'Téléphone'}</td><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;font-weight:600;text-align:${isAr ? 'left' : 'right'};">${escapeHtml(booking.phone)}</td></tr>
          <tr><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">${isAr ? 'البريد الإلكتروني' : 'E-mail'}</td><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;text-align:${isAr ? 'left' : 'right'};">${escapeHtml(booking.email)}</td></tr>
          <tr><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">${isAr ? 'التاريخ المفضل' : 'Départ souhaité'}</td><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;text-align:${isAr ? 'left' : 'right'};">${escapeHtml(booking.preferredDeparture)}</td></tr>
          <tr><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">${isAr ? 'مدينة الانطلاق' : 'Ville de départ'}</td><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;text-align:${isAr ? 'left' : 'right'};">${escapeHtml(booking.departureCity)}</td></tr>
          <tr><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">${isAr ? 'عدد المسافرين' : 'Voyageurs'}</td><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;font-weight:600;text-align:${isAr ? 'left' : 'right'};">${escapeHtml(booking.travelersCount)}</td></tr>
          <tr><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">${isAr ? 'الباقة المختارة' : 'Option tarifaire'}</td><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;font-weight:600;text-align:${isAr ? 'left' : 'right'};">${escapeHtml(booking.pricingOptionLabel)} (${escapeHtml(booking.pricingOptionPrice)} MAD)</td></tr>
          ${booking.notes ? `<tr><td style="padding:10px 0;color:#64748b;vertical-align:top;">${isAr ? 'ملاحظات' : 'Notes'}</td><td style="padding:10px 0;text-align:${isAr ? 'left' : 'right'};">${escapeHtml(booking.notes)}</td></tr>` : ''}
        </table>
        <div style="margin-top:24px;">
          <a href="${escapeHtml(adminLink)}" style="display:inline-block;background:#119C63;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:10px;">
            ${isAr ? 'عرض الطلب في لوحة التحكم' : 'Ouvrir la demande dans /admin'}
          </a>
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildCustomerConfirmationHtml(
  booking: BookingRequest,
  settings: SiteSettings,
  customBodyText?: string,
): string {
  const isAr = booking.language === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  return `<!doctype html>
<html lang="${isAr ? 'ar' : 'fr'}" dir="${dir}">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="background:#2D73A5;color:#ffffff;padding:24px 28px;">
        <h1 style="margin:0;font-size:20px;font-weight:700;">${escapeHtml(settings.companyName)}</h1>
        <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">${isAr ? 'تم استلام طلب الحجز بنجاح' : 'Votre demande de réservation a bien été reçue'}</p>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;font-size:14px;line-height:1.7;color:#334155;">
        ${
          customBodyText
            ? textToSafeParagraphs(customBodyText)
            : `<p style="margin:0 0 12px;">${isAr ? `مرحباً ${escapeHtml(booking.fullName)}،` : `Bonjour ${escapeHtml(booking.fullName)},`}</p>
        <p style="margin:0 0 16px;">
          ${isAr
            ? `شكراً لتواصلك مع سمارت أورغا. تم تسجيل طلبك المبدئي للرحلة <strong>${escapeHtml(booking.tripTitle)}</strong> تحت الرقم المرجعي <strong>${escapeHtml(booking.bookingReference)}</strong>.`
            : `Merci pour votre confiance. Votre demande de pré-réservation pour le séjour <strong>${escapeHtml(booking.tripTitle)}</strong> est enregistrée sous la référence <strong>${escapeHtml(booking.bookingReference)}</strong>.`}
        </p>
        <p style="margin:0 0 16px;">
          ${isAr
            ? 'سيتواصل معك أحد مستشارينا قريباً عبر الهاتف أو واتساب لتأكيد التوفر وإتمام إجراءات الحجز.'
            : 'Un conseiller Smart Orga vous contactera très prochainement par téléphone ou WhatsApp pour confirmer la disponibilité et finaliser votre place.'}
        </p>`
        }
        <p style="margin:12px 0 0;font-size:13px;color:#64748b;">WhatsApp : ${escapeHtml(settings.primaryWhatsapp)} · ${escapeHtml(settings.contactEmail)}</p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildPrivateQuoteHtml(
  req: PrivateTripRequest,
  appUrl: string,
  customBodyText?: string,
): string {
  const isAr = req.language === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const adminLink = `${appUrl}/admin/bookings`;
  return `<!doctype html>
<html lang="${isAr ? 'ar' : 'fr'}" dir="${dir}">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="background:#119C63;color:#ffffff;padding:24px 28px;">
        <p style="margin:0;font-size:12px;text-transform:uppercase;opacity:0.9;">Smart Orga · ${isAr ? 'طلب عرض سعر خاص' : 'Demande de devis sur-mesure'}</p>
        <h1 style="margin:8px 0 0;font-size:22px;font-weight:700;">${escapeHtml(req.requestReference)}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;font-size:14px;">
        ${customBodyText ? textToSafeParagraphs(customBodyText) : ''}
        <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
          <tr><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">Client</td><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;font-weight:600;text-align:right;">${escapeHtml(req.fullName)}</td></tr>
          <tr><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">Téléphone</td><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;font-weight:600;text-align:right;">${escapeHtml(req.phone)}</td></tr>
          <tr><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">E-mail</td><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;text-align:right;">${escapeHtml(req.email)}</td></tr>
          <tr><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">Destination</td><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;font-weight:600;text-align:right;">${escapeHtml(req.desiredDestination)}</td></tr>
          <tr><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">Type</td><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;text-align:right;">${escapeHtml(req.tripType)}</td></tr>
          <tr><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">Participants</td><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;font-weight:600;text-align:right;">${escapeHtml(req.groupSize)}</td></tr>
          <tr><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">Dates</td><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;text-align:right;">${escapeHtml(req.preferredDates)}</td></tr>
          <tr><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;">Budget</td><td style="padding:9px 0;border-bottom:1px solid #e2e8f0;text-align:right;">${escapeHtml(req.budget || 'Non précisé')}</td></tr>
          ${req.requirements ? `<tr><td style="padding:9px 0;color:#64748b;">Besoins</td><td style="padding:9px 0;text-align:right;">${escapeHtml(req.requirements)}</td></tr>` : ''}
        </table>
        <div style="margin-top:24px;">
          <a href="${escapeHtml(adminLink)}" style="display:inline-block;background:#2D73A5;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:10px;">Gérer dans /admin</a>
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendBookingEmails(
  booking: BookingRequest,
  settings: SiteSettings,
  templates?: EmailTemplatesConfig,
): Promise<EmailSendResult> {
  const resend = getResendClient();
  if (!resend) {
    return {
      status: 'not_configured',
      error: 'RESEND_API_KEY is not configured in server environment variables.',
    };
  }

  const agencyTo =
    settings.notificationEmail?.trim() ||
    process.env.AGENCY_NOTIFICATION_EMAIL?.trim() ||
    'contact@smartorga.ma';

  const vars = {
    reference: booking.bookingReference,
    tripTitle: booking.tripTitle,
    fullName: booking.fullName,
    phone: booking.phone,
    email: booking.email,
    preferredDeparture: booking.preferredDeparture,
    departureCity: booking.departureCity,
    travelersCount: booking.travelersCount,
    pricingOptionLabel: booking.pricingOptionLabel,
    pricingOptionPrice: booking.pricingOptionPrice,
  };
  const isAr = booking.language === 'ar';

  const agencySubject = templates?.agencyBooking
    ? interpolateTemplate(
        isAr ? templates.agencyBooking.subjectAr : templates.agencyBooking.subjectFr,
        vars,
        false,
      )
    : isAr
      ? `[Smart Orga] طلب حجز جديد ${booking.bookingReference} — ${booking.tripTitle}`
      : `[Smart Orga] Nouvelle demande ${booking.bookingReference} — ${booking.tripTitle}`;

  const agencyBody = templates?.agencyBooking
    ? interpolateTemplate(
        isAr ? templates.agencyBooking.bodyAr : templates.agencyBooking.bodyFr,
        vars,
        false,
      )
    : undefined;

  try {
    const agencyResp = await resend.emails.send({
      from: getFromEmail(),
      to: [agencyTo],
      replyTo: booking.email,
      subject: agencySubject,
      html: buildAgencyBookingHtml(booking, getAppUrl(), agencyBody),
    });

    if (agencyResp.error) {
      return { status: 'failed', error: agencyResp.error.message };
    }

    if (settings.sendCustomerConfirmation && booking.email) {
      const custSubject = templates?.customerConfirmation
        ? interpolateTemplate(
            isAr ? templates.customerConfirmation.subjectAr : templates.customerConfirmation.subjectFr,
            vars,
            false,
          )
        : isAr
          ? `Smart Orga — تأكيد استلام طلب الحجز ${booking.bookingReference}`
          : `Smart Orga — Demande de réservation reçue (${booking.bookingReference})`;
      const custBody = templates?.customerConfirmation
        ? interpolateTemplate(
            isAr ? templates.customerConfirmation.bodyAr : templates.customerConfirmation.bodyFr,
            vars,
            false,
          )
        : undefined;

      await resend.emails
        .send({
          from: getFromEmail(),
          to: [booking.email],
          subject: custSubject,
          html: buildCustomerConfirmationHtml(booking, settings, custBody),
        })
        .catch(() => undefined);
    }

    return { status: 'sent', messageId: agencyResp.data?.id };
  } catch (err) {
    return {
      status: 'failed',
      error: err instanceof Error ? err.message : 'Erreur d’envoi Resend',
    };
  }
}

export async function sendPrivateQuoteEmail(
  request: PrivateTripRequest,
  settings: SiteSettings,
  templates?: EmailTemplatesConfig,
): Promise<EmailSendResult> {
  const resend = getResendClient();
  if (!resend) {
    return {
      status: 'not_configured',
      error: 'RESEND_API_KEY is not configured in server environment variables.',
    };
  }

  const agencyTo =
    settings.notificationEmail?.trim() ||
    process.env.AGENCY_NOTIFICATION_EMAIL?.trim() ||
    'contact@smartorga.ma';

  const vars = {
    reference: request.requestReference,
    fullName: request.fullName,
    phone: request.phone,
    destination: request.desiredDestination,
    groupSize: request.groupSize,
    preferredDates: request.preferredDates,
    budget: request.budget || 'Non précisé',
  };
  const isAr = request.language === 'ar';

  const subject = templates?.privateQuote
    ? interpolateTemplate(
        isAr ? templates.privateQuote.subjectAr : templates.privateQuote.subjectFr,
        vars,
        false,
      )
    : `[Smart Orga] Devis sur-mesure ${request.requestReference} — ${request.desiredDestination}`;
  const body = templates?.privateQuote
    ? interpolateTemplate(
        isAr ? templates.privateQuote.bodyAr : templates.privateQuote.bodyFr,
        vars,
        false,
      )
    : undefined;

  try {
    const resp = await resend.emails.send({
      from: getFromEmail(),
      to: [agencyTo],
      replyTo: request.email,
      subject,
      html: buildPrivateQuoteHtml(request, getAppUrl(), body),
    });

    if (resp.error) {
      return { status: 'failed', error: resp.error.message };
    }
    return { status: 'sent', messageId: resp.data?.id };
  } catch (err) {
    return {
      status: 'failed',
      error: err instanceof Error ? err.message : 'Erreur d’envoi Resend',
    };
  }
}
