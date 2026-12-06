const bgHorizonColors = {
  top: [168 / 255, 216 / 255, 255 / 255],
  bottom: [76 / 255, 170 / 255, 79 / 255]
};

function hexToRgbNorm(hex) {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255
  ];
}

function drawHorizonStripe(colorTop, colorBottom) {
  if (typeof colorTop === "string") bgHorizonColors.top = hexToRgbNorm(colorTop);
  if (typeof colorBottom === "string") bgHorizonColors.bottom = hexToRgbNorm(colorBottom);
}