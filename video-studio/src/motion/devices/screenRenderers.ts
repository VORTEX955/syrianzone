function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawPhoneStatusBar(ctx: CanvasRenderingContext2D, width: number, tone: 'light' | 'dark' = 'light') {
  ctx.save();
  ctx.scale(width / 1024, width / 1024);
  const w = 1024;
  const ink = tone === 'light' ? 'rgba(248, 250, 255, 0.94)' : 'rgba(17, 21, 34, 0.88)';
  ctx.direction = 'ltr';
  ctx.fillStyle = ink;
  ctx.font = '700 34px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('9:41', 78, 92);

  // Cellular signal bars
  const sigX = w - 232;
  [10, 15, 21, 27].forEach((barH, idx) => {
    drawRoundRect(ctx, sigX + idx * 12, 105 - barH, 8, barH, 3);
    ctx.fill();
  });

  // Wi-Fi arcs
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  const wifiCx = w - 156;
  const wifiCy = 102;
  [20, 12].forEach((rad) => {
    ctx.beginPath();
    ctx.arc(wifiCx, wifiCy, rad, -Math.PI * 0.78, -Math.PI * 0.22);
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.arc(wifiCx, wifiCy - 1, 3.6, 0, Math.PI * 2);
  ctx.fill();

  // Battery icon
  const batX = w - 122;
  ctx.save();
  ctx.globalAlpha = 0.52;
  ctx.lineWidth = 3;
  drawRoundRect(ctx, batX, 78, 56, 28, 8);
  ctx.stroke();
  ctx.restore();
  drawRoundRect(ctx, batX + 5, 83, 44, 18, 4.5);
  ctx.fill();
  drawRoundRect(ctx, batX + 60, 86, 5, 12, 2.5);
  ctx.fill();
  ctx.restore();
}

export type ScreenSafeArea = { background: string; statusBarTone?: 'light' | 'dark' };

export function composeDeviceCapture(
  image: HTMLImageElement,
  device: 'phone' | 'laptop',
  width: number,
  height: number,
  style: ScreenSafeArea,
) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const padding = Math.round(height * (device === 'phone' ? 0.074 : 0.052));
  ctx.fillStyle = style.background;
  ctx.fillRect(0, 0, width, height);

  // Keep the capture's aspect ratio and crop only the bottom when it overflows the device.
  const scale = width / image.naturalWidth;
  const visibleHeight = Math.min(image.naturalHeight, (height - padding) / scale);
  ctx.drawImage(image, 0, 0, image.naturalWidth, visibleHeight, 0, padding, width, visibleHeight * scale);
  if (device === 'phone') {
    const shade = ctx.createLinearGradient(0, 0, 0, padding);
    shade.addColorStop(0, 'rgba(0,0,0,0.13)');
    shade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, padding);
    drawPhoneStatusBar(ctx, width, style.statusBarTone ?? 'dark');
  }
  return canvas;
}
