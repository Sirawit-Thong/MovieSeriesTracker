import Image, {type ImageProps} from 'next/image';

/**
 * Wrapper around next/image for external CDN images (TMDB posters and
 * backdrops, YouTube thumbnails, Google avatars). Those hosts are
 * allowlisted in `images.remotePatterns` (next.config.mjs), so images go
 * through the Next.js Image Optimization API; call sites keep their TMDB
 * size segment and `sizes` props.
 */
export default function TmdbImage({alt, ...props}: ImageProps) {
  return (
    <Image
      alt={alt}
      {...props}
    />
  );
}
