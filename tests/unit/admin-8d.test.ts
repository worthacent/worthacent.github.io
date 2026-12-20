/**
 * Phase 8D (D-080): pure helpers behind the media library. Images are
 * generated here with sharp (TEST FIXTURE shapes); no third-party image is used.
 */
import { ObjectId } from "mongodb";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { cleanFileName, processImage, sniffImageType } from "@/features/media/process";
import { MEDIA_KINDS, MEDIA_KIND_SPECS, adminMediaPath, formatBytes, publicMediaPath } from "@/features/media/limits";
import { dealImage, dealImages, storeLogoSrc, type PublishedMedia } from "@/features/media/public";
import { APPROVED_IMAGE_HOSTS, isDisplayableImageSrc, LIBRARY_IMAGE_PATH } from "@/config/images";
import { LIMITS } from "@/lib/auth/guards";

const shape = (w: number, h: number) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#2a7"/><circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 3}" fill="#fff"/></svg>`));

describe("file type detection", () => {
  it("reads the first bytes, not the name", async () => {
    expect(sniffImageType(await shape(10, 10).png().toBuffer())).toBe("image/png");
    expect(sniffImageType(await shape(10, 10).jpeg().toBuffer())).toBe("image/jpeg");
    expect(sniffImageType(await shape(10, 10).webp().toBuffer())).toBe("image/webp");
    expect(sniffImageType(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(sniffImageType(Buffer.from("GIF89a......"))).toBeNull();
    expect(sniffImageType(Buffer.from("RIFF....WAVE"))).toBeNull();
    expect(sniffImageType(new Uint8Array(0))).toBeNull();
  });
});

describe("processing", () => {
  it("rotates upright using the orientation tag before checking the size", async () => {
    // 300×100 stored with orientation 6 (rotate 90°) is a 100×300 image.
    const rotated = await shape(300, 100).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const r = await processImage(rotated, "asset");
    expect(r.ok && r.image.original).toMatchObject({ width: 100, height: 300 });
    expect(r.ok && r.image.full.info).toMatchObject({ width: 100, height: 300 });
  });

  it("never enlarges a small image and keeps transparency", async () => {
    const png = await sharp({ create: { width: 120, height: 80, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const r = await processImage(png, "logo");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.image.full.info).toMatchObject({ width: 120, height: 80, type: "image/webp" });
    expect((await sharp(r.image.full.data).metadata()).hasAlpha).toBe(true);
  });

  it("refuses animated images", async () => {
    const a = await shape(100, 100).png().toBuffer();
    const b = await shape(100, 100).negate().png().toBuffer();
    const animated = await sharp([a, b], { join: { animated: true } }).webp({ loop: 0 }).toBuffer();
    expect((await sharp(animated, { animated: true }).metadata()).pages).toBe(2);
    const r = await processImage(animated, "asset");
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toMatch(/Animated/);
  });
});

describe("limits and addresses", () => {
  it("every purpose has a non-empty box, logos are at most 200 KB and others at most 1 MB (decision A)", () => {
    for (const k of MEDIA_KINDS) {
      const s = MEDIA_KIND_SPECS[k];
      expect(s.minWidth).toBeLessThanOrEqual(s.maxWidth);
      expect(s.minHeight).toBeLessThanOrEqual(s.maxHeight);
      expect(s.maxOutputBytes).toBe(k === "logo" ? 200 * 1024 : 1024 * 1024);
    }
    expect(LIMITS["media-upload"]).toEqual({ user: [60, 3600] });
  });

  it("formats sizes and builds public and staff addresses", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5 MB");
    expect(publicMediaPath("Ab12Cd34Ef56")).toBe("/media/Ab12Cd34Ef56/full.webp");
    expect(adminMediaPath("Ab12Cd34Ef56", "thumb")).toBe("/admin/media/file/Ab12Cd34Ef56/thumb.webp");
  });

  it("cleans uploaded file names", () => {
    expect(cleanFileName("C:\\Users\\x\\photo<1>.jpg")).toBe("photo1.jpg");
    expect(cleanFileName("../../etc/passwd")).toBe("passwd");
    expect(cleanFileName("   ")).toBe("image");
    expect(cleanFileName("a".repeat(300)).length).toBe(120);
  });

  it("only approved hosts and published library paths are displayable", () => {
    expect(APPROVED_IMAGE_HOSTS).toEqual([]);
    expect(isDisplayableImageSrc("/media/Ab12Cd34Ef56/full.webp")).toBe(true);
    expect(isDisplayableImageSrc("/media/Ab12Cd34Ef56/thumb.webp")).toBe(true);
    for (const bad of ["/media/../secret/full.webp", "/media/Ab12Cd34Ef56/full.png", "//evil.example/media/Ab12Cd34Ef56/full.webp", "https://evil.example/x.png", "javascript:alert(1)", "", undefined]) {
      expect(isDisplayableImageSrc(bad as string | undefined), String(bad)).toBe(false);
    }
    expect(LIBRARY_IMAGE_PATH.test("/media/Ab12Cd34Ef56/full.webp?x=1")).toBe(false);
  });
});

describe("public image resolution", () => {
  const published = new ObjectId();
  const draft = new ObjectId();
  const media: PublishedMedia = new Map([[published.toHexString(), { src: "/media/Ab12Cd34Ef56/full.webp", alt: "TEST FIXTURE alt", width: 512, height: 512 }]]);

  it("a store logo: published library image, else nothing (initials)", () => {
    expect(storeLogoSrc({ logoMediaId: published }, media)).toBe("/media/Ab12Cd34Ef56/full.webp");
    expect(storeLogoSrc({ logoMediaId: draft }, media)).toBeUndefined();
    // URLs on hosts that are not approved are never shown (the list is empty).
    expect(storeLogoSrc({ logoUrl: "https://cdn.example/logo.png" }, media)).toBeUndefined();
    // Resolving an already-resolved row keeps it.
    expect(storeLogoSrc({ logoUrl: "/media/Ab12Cd34Ef56/full.webp" }, media)).toBe("/media/Ab12Cd34Ef56/full.webp");
  });

  it("deal images: unpublished library images are skipped; the deal's description wins over the image's alt text", () => {
    expect(dealImage([{ mediaId: draft, alt: "a" }, { mediaId: published, alt: "" }], media)).toEqual({ src: "/media/Ab12Cd34Ef56/full.webp", alt: "TEST FIXTURE alt" });
    expect(dealImage([{ mediaId: published, alt: "TEST FIXTURE deal description" }], media)?.alt).toBe("TEST FIXTURE deal description");
    expect(dealImages([{ mediaId: draft, alt: "a" }, { url: "https://cdn.example/x.png", alt: "b" }], media)).toEqual([]);
  });
});
