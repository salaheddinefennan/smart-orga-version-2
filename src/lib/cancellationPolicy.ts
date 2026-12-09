import type { Language } from '../types/smartorga';

export interface StandardCancellationPolicyContent {
  title: string;
  paragraphs: readonly string[];
}

export const STANDARD_CANCELLATION_POLICY: Record<Language, StandardCancellationPolicyContent> = {
  fr: {
    title: "Politique d'annulation",
    paragraphs: [
      'Pour toute annulation effectuée plus de 15 jours avant la date du départ, le remboursement est total (100 %).',
      'Pour toute annulation effectuée entre 7 et 15 jours avant le départ, un remboursement de 50 % du montant versé sera effectué.',
      'Pour toute annulation ou réservation effectuée moins de 7 jours avant le départ, aucun remboursement ne sera possible.',
      'En cas d’annulation par l’organisateur, le montant total sera remboursé au participant.',
    ],
  },
  ar: {
    title: 'سياسة الإلغاء',
    paragraphs: [
      'في حال إلغاء الحجز قبل أكثر من 15 يوماً من تاريخ الانطلاق، يتم استرجاع المبلغ بالكامل (100%).',
      'في حال إلغاء الحجز ما بين 7 و15 يوماً قبل تاريخ الانطلاق، يتم استرجاع 50% من المبلغ المدفوع.',
      'في حال الإلغاء أو الحجز قبل أقل من 7 أيام من تاريخ الانطلاق، لا يمكن استرجاع أي مبلغ.',
      'في حال إلغاء الرحلة من طرف المنظم، يتم إرجاع المبلغ الكامل للمشارك.',
    ],
  },
} as const;
