/* What the public may see of a version. A cropped picture keeps its uncropped original for the editor;
   what was cropped away stays private. */
export const published = content => JSON.parse(JSON.stringify(content, (key, value) => (key === 'original' ? undefined : value)));
