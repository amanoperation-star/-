// Exact AMAN & RAYA brand graphic assets matching Operations Review 04-12-2026.pdf
// Provides both crisp inline SVG strings and high-DPI PNG data-URL rendering for PPTX/Canvas exports.

export const RAYA_TRIANGLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 150" width="240" height="300">
  <defs>
    <linearGradient id="rayaGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E85E24"/>
      <stop offset="100%" stop-color="#C84316"/>
    </linearGradient>
  </defs>
  <polygon points="120,0 120,150 0,75" fill="url(#rayaGrad)"/>
  <text x="72" y="82" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="22" letter-spacing="1.2" fill="#FFFFFF">RAYA</text>
</svg>`;

export const AMAN_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 72" width="440" height="144">
  <!-- Orange triangle accent above the second 'a' -->
  <polygon points="164,12 175,3 175,18" fill="#E25822"/>
  <!-- 'aman' geometric lowercase wordmark in #00AEC7 -->
  <g fill="#00AEC7">
    <!-- a -->
    <path d="M 28 24 C 15 24 6 33 6 45 C 6 57 15 65 27 65 C 34 65 39 62 42 58 L 42 64 L 51 64 L 51 25 L 42 25 L 42 31 C 39 27 34 24 28 24 Z M 28.5 32.5 C 36 32.5 41.5 37.8 41.5 44.5 C 41.5 51.2 36 56.5 28.5 56.5 C 21 56.5 15.5 51.2 15.5 44.5 C 15.5 37.8 21 32.5 28.5 32.5 Z"/>
    <!-- m -->
    <path d="M 60 64 L 60 40 C 60 30 67 24 76 24 C 82 24 87 27 89.5 31.5 C 92.5 27 97.5 24 103.5 24 C 112.5 24 119 30 119 40 L 119 64 L 109.5 64 L 109.5 41.5 C 109.5 35.5 106 32.5 101 32.5 C 96 32.5 92.5 36 92.5 42 L 92.5 64 L 83.5 64 L 83.5 41.5 C 83.5 35.5 80 32.5 75 32.5 C 70 32.5 69.5 36 69.5 42 L 69.5 64 Z"/>
    <!-- second a -->
    <path d="M 149 24 C 136 24 127 33 127 45 C 127 57 136 65 148 65 C 155 65 160 62 163 58 L 163 64 L 172 64 L 172 25 L 163 25 L 163 31 C 160 27 155 24 149 24 Z M 149.5 32.5 C 157 32.5 162.5 37.8 162.5 44.5 C 162.5 51.2 157 56.5 149.5 56.5 C 142 56.5 136.5 51.2 136.5 44.5 C 136.5 37.8 142 32.5 149.5 32.5 Z"/>
    <!-- n -->
    <path d="M 181 64 L 181 40 C 181 30 188 24 198 24 C 208 24 214 30 214 40 L 214 64 L 204.5 64 L 204.5 41.5 C 204.5 35.5 201 32.5 196.5 32.5 C 192 32.5 190.5 36 190.5 42 L 190.5 64 Z"/>
  </g>
</svg>`;

const pngCache: Record<string, string> = {};

export async function svgToHighResPngDataUrl(
  svgString: string,
  width: number,
  height: number,
  cacheKey: string
): Promise<string> {
  if (pngCache[cacheKey]) return pngCache[cacheKey];

  return new Promise((resolve) => {
    const img = new Image();
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/png');
        pngCache[cacheKey] = dataUrl;
        URL.revokeObjectURL(url);
        resolve(dataUrl);
      } else {
        URL.revokeObjectURL(url);
        resolve('');
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve('');
    };

    img.src = url;
  });
}

export async function getBrandLogoPngs(): Promise<{ amanPng: string; rayaPng: string }> {
  const [amanPng, rayaPng] = await Promise.all([
    svgToHighResPngDataUrl(AMAN_LOGO_SVG, 440, 144, 'aman_logo_png'),
    svgToHighResPngDataUrl(RAYA_TRIANGLE_SVG, 240, 300, 'raya_triangle_png'),
  ]);
  return { amanPng, rayaPng };
}
