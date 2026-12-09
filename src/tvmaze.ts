// Keep validating links stored by the original TVmaze integration.
export function isTvmazePoster(src: string) {
  return /^https:\/\/static\.tvmaze\.com\/uploads\/images\/(?:medium_portrait|original_untouched)\/\d+\/\d+\.(?:jpe?g|png|webp)$/i.test(src);
}
