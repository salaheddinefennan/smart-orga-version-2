import type { HomepageConfig, Language } from '../types/smartorga';

export const DEFAULT_MOBILE_HERO_IMAGE =
  '/src/assets/images/hero_imlil_agafay_1796692158384.jpg';

export const MOBILE_HERO_OVERLAY_DEFAULTS = {
  fr: {
    enabled: true,
    opacity: 52,
    posX: 16,
    posY: 38,
    size: 58,
  },
  ar: {
    enabled: true,
    opacity: 52,
    posX: 84,
    posY: 38,
    size: 58,
  },
} as const;

export function clampRange(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function buildMobileHeroOverlayGradient(
  opacityPercent: number,
  posX: number,
  posY: number,
  size: number,
): string {
  const alpha = clampRange(opacityPercent, 0, 100, 52) / 100;
  const x = clampRange(posX, 0, 100, 16);
  const y = clampRange(posY, 0, 100, 38);
  const s = clampRange(size, 15, 100, 58);
  const ry = Math.max(20, Math.round(s * 1.1));
  const midAlpha = Number((alpha * 0.62).toFixed(3));
  const softAlpha = Number((alpha * 0.22).toFixed(3));
  return `radial-gradient(ellipse ${s}% ${ry}% at ${x}% ${y}%, rgba(255,255,255,${alpha}) 0%, rgba(255,255,255,${midAlpha}) 38%, rgba(255,255,255,${softAlpha}) 70%, rgba(255,255,255,0) 100%)`;
}

export interface ResolvedMobileHeroBackground {
  imageUrl: string;
  isUsingFallbackImage: boolean;
  posX: number;
  posY: number;
  overlayEnabled: boolean;
  overlayOpacity: number;
  overlayPosX: number;
  overlayPosY: number;
  overlaySize: number;
  overlayGradient: string;
}

export function resolveMobileHeroBackground(
  hero: HomepageConfig['hero'] | undefined,
  lang: Language,
): ResolvedMobileHeroBackground {
  const frImage =
    hero?.mobileHeroImageUrl?.trim() ||
    hero?.heroImageUrl?.trim() ||
    DEFAULT_MOBILE_HERO_IMAGE;
  const frPosX = clampRange(hero?.mobileHeroPositionX, 0, 100, 50);
  const frPosY = clampRange(hero?.mobileHeroPositionY, 0, 100, 50);

  if (lang === 'ar') {
    const arCustomImage = hero?.mobileHeroImageUrlAr?.trim() || '';
    const isUsingFallbackImage = !arCustomImage;
    const imageUrl = arCustomImage || frImage;
    const posX = clampRange(
      hero?.mobileHeroPositionXAr,
      0,
      100,
      isUsingFallbackImage ? frPosX : 50,
    );
    const posY = clampRange(
      hero?.mobileHeroPositionYAr,
      0,
      100,
      isUsingFallbackImage ? frPosY : 50,
    );
    const overlayEnabled =
      hero?.mobileHeroOverlayEnabledAr ?? MOBILE_HERO_OVERLAY_DEFAULTS.ar.enabled;
    const overlayOpacity = clampRange(
      hero?.mobileHeroOverlayOpacityAr,
      0,
      100,
      MOBILE_HERO_OVERLAY_DEFAULTS.ar.opacity,
    );
    const overlayPosX = clampRange(
      hero?.mobileHeroOverlayPosXAr,
      0,
      100,
      MOBILE_HERO_OVERLAY_DEFAULTS.ar.posX,
    );
    const overlayPosY = clampRange(
      hero?.mobileHeroOverlayPosYAr,
      0,
      100,
      MOBILE_HERO_OVERLAY_DEFAULTS.ar.posY,
    );
    const overlaySize = clampRange(
      hero?.mobileHeroOverlaySizeAr,
      15,
      100,
      MOBILE_HERO_OVERLAY_DEFAULTS.ar.size,
    );

    return {
      imageUrl,
      isUsingFallbackImage,
      posX,
      posY,
      overlayEnabled,
      overlayOpacity,
      overlayPosX,
      overlayPosY,
      overlaySize,
      overlayGradient: buildMobileHeroOverlayGradient(
        overlayOpacity,
        overlayPosX,
        overlayPosY,
        overlaySize,
      ),
    };
  }

  const overlayEnabled =
    hero?.mobileHeroOverlayEnabledFr ?? MOBILE_HERO_OVERLAY_DEFAULTS.fr.enabled;
  const overlayOpacity = clampRange(
    hero?.mobileHeroOverlayOpacityFr,
    0,
    100,
    MOBILE_HERO_OVERLAY_DEFAULTS.fr.opacity,
  );
  const overlayPosX = clampRange(
    hero?.mobileHeroOverlayPosXFr,
    0,
    100,
    MOBILE_HERO_OVERLAY_DEFAULTS.fr.posX,
  );
  const overlayPosY = clampRange(
    hero?.mobileHeroOverlayPosYFr,
    0,
    100,
    MOBILE_HERO_OVERLAY_DEFAULTS.fr.posY,
  );
  const overlaySize = clampRange(
    hero?.mobileHeroOverlaySizeFr,
    15,
    100,
    MOBILE_HERO_OVERLAY_DEFAULTS.fr.size,
  );

  return {
    imageUrl: frImage,
    isUsingFallbackImage: false,
    posX: frPosX,
    posY: frPosY,
    overlayEnabled,
    overlayOpacity,
    overlayPosX,
    overlayPosY,
    overlaySize,
    overlayGradient: buildMobileHeroOverlayGradient(
      overlayOpacity,
      overlayPosX,
      overlayPosY,
      overlaySize,
    ),
  };
}
