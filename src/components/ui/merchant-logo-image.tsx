"use client";

import Image from "next/image";
import { useState, type CSSProperties, type ReactNode } from "react";

/**
 * The logo box of MerchantLogo when a logo URL exists. If the image fails to
 * load, the initials fallback replaces the whole box, so a broken logo is never
 * displayed. Decorative (empty alt, hidden from assistive technology): every
 * place that shows a logo also shows the merchant's name next to it.
 */
export function MerchantLogoImage({
  src,
  boxStyle,
  boxClassName,
  imageSize,
  fallback,
}: {
  src: string;
  boxStyle: CSSProperties;
  boxClassName: string;
  /** Intrinsic size hint for next/image; CSS sizes the image to the box. */
  imageSize: { width: number; height: number };
  fallback: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return fallback;
  return (
    // Fixed box (no layout shift); the image keeps its own aspect ratio inside the inset (never cropped or stretched).
    <span className={boxClassName} style={boxStyle} aria-hidden="true">
      <Image src={src} alt="" {...imageSize} className="size-full object-contain" data-merchant-logo="" onError={() => setFailed(true)} />
    </span>
  );
}
