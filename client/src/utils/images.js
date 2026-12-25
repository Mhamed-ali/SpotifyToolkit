/** The smallest picture that is at least `width` wide, or else the largest. Spotify sends the largest first. */
export const pickImage = (images, width) =>
    ((images ?? []).findLast(image => image.width >= width) ?? images?.[0])?.url;
