import { useState, type ComponentProps } from "react";

export function FoodImage({ src, alt, ...props }: ComponentProps<"img"> & { alt: string }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  if (!src || failedSrc === src) {
    return <span className="al-muted-note" role="img" aria-label={alt}>图片暂不可用</span>;
  }
  return <img loading="lazy" {...props} src={src} alt={alt} onError={() => setFailedSrc(src)} />;
}
